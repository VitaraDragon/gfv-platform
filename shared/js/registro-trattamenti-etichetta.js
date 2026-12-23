/**
 * Valori d'etichetta per «Leggi scheda».
 * GFV non consiglia dosi: mostra solo quanto è scritto in etichetta.
 * Un file per numero di registrazione, caricato on demand.
 * @module shared/js/registro-trattamenti-etichetta
 */

import { getBasePath } from '../../core/services/path-resolver.js';

export const MSG_ETICHETTA_MANCANTE = "Valori d'etichetta non ancora disponibili in GFV per questo prodotto: vedi etichetta";
export const MSG_ETICHETTA_NON_ESTRATTA = 'Su questa coltura il valore non è ancora estratto: vedi etichetta';
export const MSG_ETICHETTA_COLTURA_ASSENTE = 'In etichetta non trovo questa coltura';
/** Template: sostituire `{coltura}` con il nome indicato dall'azienda. Solo avviso: non precompila dosi. */
export const MSG_ETICHETTA_COLTURA_GENERICA = "L'etichetta cita gli ortaggi in generale, non {coltura}: controlla l'etichetta";
export const MSG_ETICHETTA_SENZA_COLTURA = "Indica la coltura per leggere i valori in etichetta.";
export const MSG_ETICHETTA_DA_RICONTROLLARE = "Etichetta forse aggiornata dopo l'estrazione: da ricontrollare";
export const TESTO_VALORI_ETICHETTA = "Valori letti dall'etichetta del prodotto. Controllali e premi Conferma: fa fede l'etichetta.";
export const FRASE_VALORE_ESTRATTO = "Valore estratto automaticamente dall'etichetta, può contenere errori. Fa fede l'etichetta autorizzata.";
export const FRASE_CONFERMA_CONTROLLATA = "Confermando dichiari di aver controllato i valori riempiti dall'etichetta";

/** Gruppi del vocabolario che coprono colture ortive (non la categoria generica «ortaggi»). */
const GRUPPI_ORTIVI = new Set([
  'solanacee',
  'cucurbitacee',
  'legumi',
  'cavoli',
  'cavoli a testa',
  'cavoli ad infiorescenza',
  'cavoli a testa e infiorescenza',
  'lattughe e insalate',
  'spinaci e simili'
]);

/** Colture del catalogo orticole non sempre presenti nei gruppi. */
const COLTURE_ORTIVE_EXTRA = ['fragola', 'insalata', 'bietola', 'cavolo'];

const cacheSchede = new Map();
let cacheVocabolario = null;
let cacheIndice = null;
let cacheElencoMinistero = null;
let cacheColtureProdotti = null;

/** Svuota le cache di caricamento (solo test / hot-reload). */
export function svuotaCacheEtichette() {
  cacheSchede.clear();
  cacheVocabolario = null;
  cacheIndice = null;
  cacheElencoMinistero = null;
  cacheColtureProdotti = null;
}

export function normalizzaNomeColtura(value) {
  return String(value == null ? '' : value)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[*']/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function variantiPlurali(nome) {
  const out = [];
  if (nome.length > 3 && nome.endsWith('i')) {
    out.push(nome.slice(0, -1) + 'o', nome.slice(0, -1) + 'e');
  }
  if (nome.length > 4 && (nome.endsWith('che') || nome.endsWith('ghe'))) {
    out.push(nome.slice(0, -2) + 'a');
  } else if (nome.length > 4 && nome.endsWith('e')) {
    out.push(nome.slice(0, -1) + 'a');
  }
  return out;
}

/** Forme da confrontare con `colture` e con i sinonimi del vocabolario. */
export function candidatiColtura(value, vocabolario) {
  const voc = vocabolario || {};
  const sinonimi = voc.sinonimi || {};
  const padre = voc.padre || {};
  const visti = [];
  const aggiungi = (nome) => {
    const n = normalizzaNomeColtura(nome);
    if (!n || visti.includes(n)) return;
    visti.push(n);
  };
  const base = normalizzaNomeColtura(value);
  if (!base) return visti;
  const semi = [base, ...variantiPlurali(base)];
  semi.forEach((nome) => {
    aggiungi(nome);
    if (sinonimi[nome]) aggiungi(sinonimi[nome]);
  });
  visti.slice().forEach((nome) => {
    if (padre[nome]) aggiungi(padre[nome]);
    if (sinonimi[nome]) aggiungi(sinonimi[nome]);
  });
  return visti;
}

function coltureRiga(riga) {
  return (Array.isArray(riga && riga.colture) ? riga.colture : [])
    .map(normalizzaNomeColtura)
    .filter(Boolean);
}

export function rigaCopreColtura(riga, candidati) {
  if (!riga || !candidati || !candidati.length) return false;
  const colture = coltureRiga(riga);
  if (candidati.some((c) => colture.includes(c))) return true;
  const gruppo = normalizzaNomeColtura(riga.gruppo);
  return !!(gruppo && candidati.includes(gruppo));
}

function tieneAmbiente(riga, serra) {
  const ambiente = normalizzaNomeColtura(riga && riga.ambiente);
  if (!ambiente) return true;
  const eSerra = ambiente.includes('serra');
  if (serra) return eSerra;
  return !eSerra || ambiente.includes('pieno');
}

/** Vera se la riga è la categoria generica «ortaggi», non un sottogruppo (es. ortaggi a foglia). */
export function rigaCategoriaOrtaggi(riga) {
  const colture = coltureRiga(riga);
  if (colture.includes('ortaggi')) return true;
  return normalizzaNomeColtura(riga && riga.gruppo) === 'ortaggi';
}

/**
 * Righe «Ortaggi» generiche, filtrate con `tieneAmbiente` (serra / pieno campo).
 * Non espande la categoria alle singole colture: solo riferimento di testo.
 * Nessun fallback se l'ambiente non coincide (diverso da `righePerColtura`).
 */
export function righeCategoriaOrtaggi(scheda, coltura) {
  const tutte = (scheda && Array.isArray(scheda.righe) ? scheda.righe : [])
    .filter(rigaCategoriaOrtaggi);
  if (!tutte.length) return [];
  const serra = /serra/.test(normalizzaNomeColtura(coltura));
  return tutte.filter((riga) => tieneAmbiente(riga, serra));
}

/** Toglie «serra» / «pieno campo» dal nome così «pomodoro serra» resta ortiva. */
function colturaSenzaAmbiente(value) {
  return normalizzaNomeColtura(value)
    .replace(/\b(in\s+)?serra\b/g, ' ')
    .replace(/\bpieno\s+campo\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Vera se la coltura appartiene ai gruppi ortivi del vocabolario (senza usare «ortaggi» come padre). */
export function eColturaOrtiva(coltura, vocabolario) {
  const base = colturaSenzaAmbiente(coltura) || String(coltura == null ? '' : coltura).trim();
  const candidati = candidatiColtura(base, vocabolario);
  if (!candidati.length) return false;
  const gruppi = (vocabolario && vocabolario.gruppi) || {};
  const ortive = new Set(COLTURE_ORTIVE_EXTRA.map(normalizzaNomeColtura));
  Object.keys(gruppi).forEach((nome) => {
    const n = normalizzaNomeColtura(nome);
    if (!n.startsWith('ortaggi') && !GRUPPI_ORTIVI.has(n)) return;
    (gruppi[nome] || []).forEach((c) => ortive.add(normalizzaNomeColtura(c)));
  });
  return candidati.some((c) => ortive.has(c));
}

export function messaggioColturaGenerica(coltura) {
  const nome = String(coltura == null ? '' : coltura).trim() || 'questa coltura';
  return MSG_ETICHETTA_COLTURA_GENERICA.replace('{coltura}', nome);
}

/** Righe la cui lista `colture` (o il gruppo nominato) contiene la coltura. */
export function righePerColtura(scheda, coltura, vocabolario) {
  const candidati = candidatiColtura(coltura, vocabolario);
  const tutte = (scheda && Array.isArray(scheda.righe) ? scheda.righe : [])
    .filter((riga) => rigaCopreColtura(riga, candidati));
  if (!tutte.length) return [];
  const serra = /serra/.test(normalizzaNomeColtura(coltura));
  const filtrate = tutte.filter((riga) => tieneAmbiente(riga, serra));
  return filtrate.length ? filtrate : tutte;
}

function stessaAvversitaScheda(riga, nome) {
  const a = chiaveAvversita(riga);
  const b = chiaveAvversita({ avversita: nome });
  if (!b || b === 'senza') return false;
  return a === b || a.startsWith(b + ' ') || b.startsWith(a + ' ');
}

/**
 * Intervallo dose/ha della riga d'etichetta per coltura e avversità.
 * Senza avversità risponde solo se resta una riga sola. Unità diverse → null.
 */
export function intervalloDoseHa(scheda, { coltura, avversita, dose } = {}) {
  if (!scheda || !Array.isArray(scheda.righe)) return null;
  let righe = righePerColtura(scheda, coltura || '', null);
  if (!righe.length) return null;
  const nome = String(avversita || '').trim();
  if (nome) {
    const filtrate = righe.filter((riga) => stessaAvversitaScheda(riga, nome));
    if (!filtrate.length) return null;
    righe = filtrate;
  } else if (righe.length !== 1) {
    return null;
  }
  const doseN = dose == null || dose === '' ? null : Number(dose);
  const doseOk = Number.isFinite(doseN);
  // Se c'è una dose scritta, preferisci la fascia che la contiene (con condizione).
  if (doseOk) {
    const fasce = [];
    righe.forEach((riga) => {
      (riga.dose_ha || []).forEach((voce) => {
        if (!voce || (voce.min == null && voce.max == null)) return;
        const vmin = voce.min != null && Number.isFinite(Number(voce.min)) ? Number(voce.min) : null;
        const vmax = voce.max != null && Number.isFinite(Number(voce.max)) ? Number(voce.max) : null;
        const dentro = (vmin == null || doseN + 1e-9 >= vmin) && (vmax == null || doseN - 1e-9 <= vmax);
        if (!dentro) return;
        fasce.push({
          min: vmin,
          max: vmax,
          unita: String(voce.unita || '').trim(),
          condizione: String(voce.condizione || '').trim()
        });
      });
    });
    if (fasce.length === 1) return fasce[0];
    if (fasce.length > 1) {
      const stessa = fasce.every((f) => f.min === fasce[0].min && f.max === fasce[0].max
        && f.unita.toLowerCase() === fasce[0].unita.toLowerCase()
        && f.condizione === fasce[0].condizione);
      if (stessa) return fasce[0];
    }
  }
  let min = null;
  let max = null;
  let unita = '';
  let unitaMista = false;
  const condizioni = [];
  righe.forEach((riga) => {
    (riga.dose_ha || []).forEach((voce) => {
      if (!voce || (voce.min == null && voce.max == null)) return;
      const u = String(voce.unita || '').trim();
      if (u) {
        if (!unita) unita = u;
        else if (unita.toLowerCase() !== u.toLowerCase()) unitaMista = true;
      }
      if (voce.min != null && Number.isFinite(Number(voce.min))) {
        const n = Number(voce.min);
        min = min == null ? n : Math.min(min, n);
      }
      if (voce.max != null && Number.isFinite(Number(voce.max))) {
        const n = Number(voce.max);
        max = max == null ? n : Math.max(max, n);
      }
      const cond = String(voce.condizione || '').trim();
      if (cond) condizioni.push(cond);
    });
  });
  if (unitaMista || (min == null && max == null)) return null;
  const condizioneUnica = condizioni.length === 1
    ? condizioni[0]
    : (condizioni.length > 1 && condizioni.every((c) => c === condizioni[0]) ? condizioni[0] : '');
  return { min, max, unita, condizione: condizioneUnica || '' };
}

/** Minimo, massimo e unità da scrivere sulla riga prodotto alla Conferma. */
export function limitiDoseDaScheda(scheda, { coltura, avversita } = {}) {
  const intervallo = intervalloDoseHa(scheda, { coltura, avversita });
  if (!intervallo) return {};
  return {
    doseMinHa: intervallo.min,
    doseMaxHa: intervallo.max,
    unitaDose: intervallo.unita || null
  };
}

export function colturaNonEstratta(scheda, coltura, vocabolario) {
  const candidati = candidatiColtura(coltura, vocabolario);
  const lista = scheda && Array.isArray(scheda.colture_non_estratte) ? scheda.colture_non_estratte : [];
  return lista.some((nome) => candidati.includes(normalizzaNomeColtura(nome)));
}

function fmtNum(value) {
  if (value == null || value === '') return '';
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return String(n).replace('.', ',');
}

function stessoNumero(a, b) {
  const x = Number(a);
  const y = Number(b);
  return Number.isFinite(x) && x === y;
}

export function etichettaPeriodo(periodo) {
  const originale = String(periodo || '').trim();
  const n = normalizzaNomeColtura(originale);
  if (!n) return '';
  if (n === 'anno') return "all'anno";
  if (n === 'ciclo') return 'a ciclo';
  if (n === 'stagione') return 'a stagione';
  return originale;
}

function testoAvversita(riga) {
  const t = String(riga && riga.avversita || '').trim();
  return t || 'Senza avversità indicata';
}

export function chiaveAvversita(riga) {
  return normalizzaNomeColtura(testoAvversita(riga)) || 'senza';
}

export function avversitaDelleRighe(righe) {
  const out = [];
  const visti = new Set();
  (righe || []).forEach((riga) => {
    const chiave = chiaveAvversita(riga);
    if (visti.has(chiave)) return;
    visti.add(chiave);
    out.push({ chiave, testo: testoAvversita(riga), idRiga: riga && riga.id ? String(riga.id) : '' });
  });
  return out;
}

function baseVoce(v, riga, campo) {
  return {
    campo,
    pagina: v && v.pagina != null && Number.isFinite(Number(v.pagina)) ? Number(v.pagina) : null,
    citazione: v && v.citazione ? String(v.citazione) : '',
    idRiga: riga && riga.id ? String(riga.id) : '',
    condizione: v && v.condizione ? String(v.condizione).trim() : '',
    epoca: riga && riga.epoca ? String(riga.epoca).trim() : '',
    periodo: v && v.periodo ? String(v.periodo).trim() : '',
    nonNecessario: false
  };
}

function voceDose(v, riga, campo) {
  if (!v || (v.min == null && v.max == null)) return null;
  const unita = v.unita ? String(v.unita).trim() : '';
  const intervallo = v.min != null && v.max != null && !stessoNumero(v.min, v.max);
  const n = v.min != null ? v.min : v.max;
  const valore = intervallo ? `da ${fmtNum(v.min)} a ${fmtNum(v.max)}` : fmtNum(n);
  if (!valore) return null;
  let testo = intervallo
    ? `da ${fmtNum(v.min)} a ${fmtNum(v.max)}${unita ? ' ' + unita : ''}`
    : `${fmtNum(n)}${unita ? ' ' + unita : ''}`;
  if (v.condizione) testo += ' — ' + String(v.condizione).trim();
  return {
    ...baseVoce(v, riga, campo),
    testo,
    valore,
    unita,
    scrivibile: !intervallo
  };
}

/** Fase della pianta scritta al posto dei giorni (es. «fine fioritura (BBCH 69)»). */
export function faseCarenza(v) {
  if (!v || v.non_necessario === true || fmtNum(v.giorni)) return '';
  return String(v.testo || v.condizione || '').trim();
}

function voceCarenza(v, riga) {
  if (!v) return null;
  const non = v.non_necessario === true;
  const fase = faseCarenza(v);
  if (fase) {
    return {
      ...baseVoce(v, riga, 'carenza'),
      testo: fase,
      valore: '',
      unita: '',
      scrivibile: false,
      aFase: true
    };
  }
  const valore = non ? 'non necessaria' : fmtNum(v.giorni);
  if (!valore) return null;
  const base = non ? 'non necessaria' : `${valore} giorni`;
  const testo = v.condizione ? `${base} — ${String(v.condizione).trim()}` : base;
  return {
    ...baseVoce(v, riga, 'carenza'),
    testo,
    valore,
    unita: non ? '' : 'giorni',
    scrivibile: true,
    nonNecessario: non
  };
}

function voceMassimo(v, riga) {
  if (!v || v.numero == null) return null;
  const valore = fmtNum(v.numero);
  if (!valore) return null;
  const periodo = etichettaPeriodo(v.periodo);
  const pezzi = [periodo ? `${valore} ${periodo}` : valore];
  if (v.condizione) pezzi.push(String(v.condizione).trim());
  if (riga && riga.epoca) pezzi.push(String(riga.epoca).trim());
  return {
    ...baseVoce(v, riga, 'massimo'),
    testo: pezzi.filter(Boolean).join(' — '),
    valore,
    unita: '',
    scrivibile: true
  };
}

function voceIntervallo(v, riga) {
  if (!v || (v.min == null && v.max == null)) return null;
  const intervallo = v.min != null && v.max != null && !stessoNumero(v.min, v.max);
  const n = v.min != null ? v.min : v.max;
  const valore = intervallo ? `da ${fmtNum(v.min)} a ${fmtNum(v.max)}` : fmtNum(n);
  if (!valore) return null;
  const base = intervallo
    ? `da ${fmtNum(v.min)} a ${fmtNum(v.max)} giorni`
    : `${fmtNum(n)} giorni`;
  const pezzi = [base];
  if (v.condizione) pezzi.push(String(v.condizione).trim());
  if (riga && riga.epoca) pezzi.push(String(riga.epoca).trim());
  if (v.periodo) {
    const periodo = etichettaPeriodo(v.periodo);
    if (periodo) pezzi.push(periodo);
  }
  return {
    ...baseVoce(v, riga, 'intervallo'),
    testo: pezzi.filter(Boolean).join(' — '),
    valore,
    unita: 'giorni',
    scrivibile: !intervallo
  };
}

function dedupeVoci(voci) {
  const out = [];
  const visti = new Set();
  voci.forEach((voce) => {
    if (!voce) return;
    const chiave = [voce.valore, voce.unita, voce.condizione, voce.epoca, voce.periodo, voce.testo].join('|');
    if (visti.has(chiave)) return;
    visti.add(chiave);
    out.push(voce);
  });
  return out;
}

/**
 * «In etichetta: …» dalle dosi di una riga d'etichetta. La dose per ettolitro
 * compare solo se l'etichetta non ha una dose per ettaro. Vuoto se non c'è dose.
 */
export function testoDoseInEtichetta(riga) {
  if (!riga) return '';
  let voci = dedupeVoci((riga.dose_ha || []).map((v) => voceDose(v, riga, 'doseHa')));
  if (!voci.length) voci = dedupeVoci((riga.dose_hl || []).map((v) => voceDose(v, riga, 'doseHl')));
  if (!voci.length) return '';
  return 'In etichetta: ' + voci.map((v) => v.testo).join('; ');
}

function campoDaVoci(voci, dettaglioSempre) {
  const lista = dedupeVoci(voci);
  const unica = lista.length === 1 && lista[0].scrivibile ? lista[0] : null;
  const unita = lista.length && lista.every((v) => v.unita === lista[0].unita) ? (lista[0].unita || '') : '';
  return {
    scrivi: unica ? unica.valore : '',
    unita,
    voci: lista,
    dettaglioSempre: !!dettaglioSempre,
    voceScritta: unica
  };
}

function campoVuoto(dettaglioSempre) {
  return { scrivi: '', unita: '', voci: [], dettaglioSempre: !!dettaglioSempre, voceScritta: null };
}

function campiDalleRighe(righe) {
  const doseHa = [];
  const doseHl = [];
  const carenza = [];
  const massimo = [];
  const intervallo = [];
  righe.forEach((riga) => {
    (riga.dose_ha || []).forEach((v) => doseHa.push(voceDose(v, riga, 'doseHa')));
    (riga.dose_hl || []).forEach((v) => doseHl.push(voceDose(v, riga, 'doseHl')));
    (riga.carenza || []).forEach((v) => carenza.push(voceCarenza(v, riga)));
    (riga.max_trattamenti || []).forEach((v) => massimo.push(voceMassimo(v, riga)));
    (riga.intervallo_giorni || []).forEach((v) => intervallo.push(voceIntervallo(v, riga)));
  });
  return {
    doseHa: campoDaVoci(doseHa, false),
    doseHl: campoDaVoci(doseHl, false),
    carenza: campoDaVoci(carenza, false),
    massimo: campoDaVoci(massimo, true),
    intervallo: campoDaVoci(intervallo, true)
  };
}

function campiVuoti() {
  return {
    doseHa: campoVuoto(false),
    doseHl: campoVuoto(false),
    carenza: campoVuoto(false),
    massimo: campoVuoto(true),
    intervallo: campoVuoto(true)
  };
}

function metaVuota() {
  return {
    fonte: '',
    titolare: '',
    dataEtichetta: '',
    dataEstrazione: '',
    etichettaId: '',
    numeroRegistrazione: ''
  };
}

export function metaEtichetta(scheda) {
  if (!scheda || typeof scheda !== 'object') return metaVuota();
  return {
    fonte: scheda.fonte ? String(scheda.fonte).trim() : '',
    titolare: scheda.titolare ? String(scheda.titolare).trim() : '',
    dataEtichetta: scheda.data_etichetta ? String(scheda.data_etichetta).trim() : '',
    dataEstrazione: scheda.data_estrazione ? String(scheda.data_estrazione).trim() : '',
    etichettaId: scheda.etichetta_id != null && String(scheda.etichetta_id).trim()
      ? String(scheda.etichetta_id).trim()
      : '',
    numeroRegistrazione: scheda.numero_registrazione ? String(scheda.numero_registrazione).trim() : ''
  };
}

/** gg/mm/aaaa oppure aaaa-mm-gg, per confrontare e per mostrare. */
export function dataItalianaConfronto(value) {
  const t = String(value == null ? '' : value).trim();
  let m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return m[3] + m[2] + m[1];
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + m[2] + m[3];
  return '';
}

export function dataItalianaVisibile(value) {
  const t = String(value == null ? '' : value).trim();
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[3] + '/' + iso[2] + '/' + iso[1];
  return t;
}

/** Vera solo se la revisione è successiva alla data dell'etichetta scaricata. */
export function etichettaDaRicontrollare(dataEtichetta, dataRevisione) {
  const etichetta = dataItalianaConfronto(dataEtichetta);
  const revisione = dataItalianaConfronto(dataRevisione);
  if (!etichetta || !revisione) return false;
  return revisione > etichetta;
}

/**
 * Il CSV PROD_FTS_6_20261116 non ha una data di variazione né di revisione.
 * Ha solo data_registrazione, data_scadenza_autorizzazione, data_decreto_revoca
 * e data_decorrenza_revoca: nessuna di queste dice che l'etichetta è cambiata.
 * Si legge solo un campo esplicito, se un giorno il prodotto lo porta.
 */
export function dataRevisioneOpenData(prodotto) {
  if (!prodotto || typeof prodotto !== 'object') return '';
  const v = prodotto.dataVariazione || prodotto.dataRevisione || '';
  return String(v || '').trim();
}

export function testoConsultaEtichetta(numero) {
  const cifre = String(numero == null ? '' : numero).replace(/\D/g, '');
  const vis = cifre.replace(/^0+(?=\d)/, '');
  if (!vis) return '';
  return 'Reg. n. ' + vis + ', consultabile su fitosanitari.salute.gov.it';
}

function vistaBase(stato, messaggio, meta) {
  return {
    stato,
    messaggio,
    meta: meta || metaVuota(),
    avversita: [],
    avversitaScelta: null,
    campi: campiVuoti()
  };
}

/**
 * Vista per il form. Non sceglie un'avversità se ce n'è più di una,
 * e non scrive un numero se la dose è un intervallo o ha condizioni diverse.
 * `avversitaScelta` vuota forza la scelta; `altra` lascia il campo libero.
 */
export function preparaEtichetta({ scheda, coltura, vocabolario, avversitaScelta, dataRevisione } = {}) {
  if (!scheda || !Array.isArray(scheda.righe)) {
    return vistaBase('mancante', MSG_ETICHETTA_MANCANTE, metaEtichetta(scheda));
  }
  const meta = metaEtichetta(scheda);
  if (etichettaDaRicontrollare(meta.dataEtichetta, dataRevisione)) {
    return vistaBase('da-ricontrollare', MSG_ETICHETTA_DA_RICONTROLLARE, meta);
  }
  const nomeColtura = String(coltura == null ? '' : coltura).trim();
  if (!nomeColtura) {
    return vistaBase('senza-coltura', MSG_ETICHETTA_SENZA_COLTURA, meta);
  }
  const righe = righePerColtura(scheda, nomeColtura, vocabolario);
  if (!righe.length) {
    if (colturaNonEstratta(scheda, nomeColtura, vocabolario)) {
      return vistaBase('non-estratta', MSG_ETICHETTA_NON_ESTRATTA, meta);
    }
    // Categoria «ortaggi» solo come avviso testuale: campi vuoti, nessuna precompilazione.
    if (eColturaOrtiva(nomeColtura, vocabolario)
        && righeCategoriaOrtaggi(scheda, nomeColtura).length) {
      return vistaBase('coltura-generica', messaggioColturaGenerica(nomeColtura), meta);
    }
    return vistaBase('coltura-assente', MSG_ETICHETTA_COLTURA_ASSENTE, meta);
  }
  const avversita = avversitaDelleRighe(righe);
  let scelta = avversitaScelta == null ? null : String(avversitaScelta);
  if (scelta == null) {
    scelta = avversita.length === 1 ? avversita[0].chiave : '';
  }
  if (scelta && scelta !== 'altra' && !avversita.some((a) => a.chiave === scelta)) {
    scelta = avversita.length === 1 ? avversita[0].chiave : '';
  }
  const righeScelte = scelta && scelta !== 'altra'
    ? righe.filter((riga) => chiaveAvversita(riga) === scelta)
    : [];
  return {
    stato: 'pronto',
    messaggio: '',
    meta,
    avversita,
    avversitaScelta: scelta || null,
    campi: righeScelte.length ? campiDalleRighe(righeScelte) : campiVuoti()
  };
}

export function numeroFileEtichetta(numero) {
  const t = String(numero == null ? '' : numero).replace(/\s+/g, '');
  if (!/^\d+$/.test(t)) return '';
  return t.length >= 6 ? t : t.padStart(6, '0');
}

function basePulita(base) {
  if (base == null || base === '/' || base === '') return '';
  return String(base).replace(/\/$/, '');
}

export function percorsoValoriEtichetta(numero, base) {
  const id = numeroFileEtichetta(numero);
  if (!id) return '';
  return basePulita(base) + '/shared/data/fitofarmaci-etichette/per-registrazione/' + id + '.json';
}

export function percorsoVocabolarioColture(base) {
  return basePulita(base) + '/shared/data/fitofarmaci-etichette/colture-vocabolario.json';
}

export function percorsoIndiceEtichette(base) {
  return basePulita(base) + '/shared/data/fitofarmaci-etichette/indice.json';
}

export function percorsoElencoProdottiMinistero(base) {
  return basePulita(base) + '/shared/data/fitofarmaci-etichette/elenco-prodotti.json';
}

export function percorsoColtureProdotti(base) {
  return basePulita(base) + '/shared/data/fitofarmaci-etichette/colture-prodotti.json';
}

/** Vera se il numero ha una scheda locale (è in indice.json). */
export function numeroHaSchedaInIndice(numero, indice) {
  const id = numeroFileEtichetta(numero);
  if (!id) return false;
  const prodotti = indice && Array.isArray(indice.prodotti) ? indice.prodotti : [];
  return prodotti.some((p) => numeroFileEtichetta(p && p.numero_registrazione) === id);
}

function baseDalBrowser() {
  if (typeof window === 'undefined') return '';
  return getBasePath();
}

export async function caricaSchedaEtichetta(numero, opzioni = {}) {
  const id = numeroFileEtichetta(numero);
  if (!id) return null;
  const usaCache = !opzioni.fetch;
  if (usaCache && cacheSchede.has(id)) return cacheSchede.get(id);
  // Evita 404: se l'indice è carico e il numero non c'è, non chiedere il JSON.
  if (!opzioni.forzaFetch) {
    const indice = opzioni.indice
      || (usaCache && cacheIndice)
      || await caricaIndiceEtichette(opzioni);
    const prodottiIndice = indice && Array.isArray(indice.prodotti) ? indice.prodotti : [];
    if (prodottiIndice.length && !numeroHaSchedaInIndice(id, indice)) {
      if (usaCache) cacheSchede.set(id, null);
      return null;
    }
  }
  const fetchFn = opzioni.fetch || globalThis.fetch;
  const base = opzioni.basePath != null ? opzioni.basePath : baseDalBrowser();
  const url = percorsoValoriEtichetta(numero, base);
  if (!url || typeof fetchFn !== 'function') return null;
  try {
    const res = await fetchFn(url);
    if (!res || !res.ok) {
      if (usaCache) cacheSchede.set(id, null);
      return null;
    }
    const json = await res.json();
    if (!json || !Array.isArray(json.righe)) {
      if (usaCache) cacheSchede.set(id, null);
      return null;
    }
    if (usaCache) cacheSchede.set(id, json);
    return json;
  } catch (e) {
    return null;
  }
}

export async function caricaVocabolarioColture(opzioni = {}) {
  const usaCache = !opzioni.fetch;
  if (usaCache && cacheVocabolario) return cacheVocabolario;
  const fetchFn = opzioni.fetch || globalThis.fetch;
  const base = opzioni.basePath != null ? opzioni.basePath : baseDalBrowser();
  const url = percorsoVocabolarioColture(base);
  if (typeof fetchFn !== 'function') return null;
  try {
    const res = await fetchFn(url);
    if (!res || !res.ok) return null;
    const json = await res.json();
    if (!json || typeof json !== 'object') return null;
    if (usaCache) cacheVocabolario = json;
    return json;
  } catch (e) {
    return null;
  }
}

export async function caricaIndiceEtichette(opzioni = {}) {
  const usaCache = !opzioni.fetch;
  if (usaCache && cacheIndice) return cacheIndice;
  const fetchFn = opzioni.fetch || globalThis.fetch;
  const base = opzioni.basePath != null ? opzioni.basePath : baseDalBrowser();
  const url = percorsoIndiceEtichette(base);
  if (typeof fetchFn !== 'function') return { prodotti: [] };
  try {
    const res = await fetchFn(url);
    if (!res || !res.ok) return { prodotti: [] };
    const json = await res.json();
    const indice = json && Array.isArray(json.prodotti) ? json : { prodotti: [] };
    if (usaCache) cacheIndice = indice;
    return indice;
  } catch (e) {
    return { prodotti: [] };
  }
}

/**
 * Elenco completo open data Ministero (senza dosi). Caricato solo alla prima ricerca
 * o al primo bisogno di stato amministrativo, una volta sola.
 */
export async function caricaElencoProdottiMinistero(opzioni = {}) {
  const usaCache = !opzioni.fetch;
  if (usaCache && cacheElencoMinistero) return cacheElencoMinistero;
  const fetchFn = opzioni.fetch || globalThis.fetch;
  const base = opzioni.basePath != null ? opzioni.basePath : baseDalBrowser();
  const url = percorsoElencoProdottiMinistero(base);
  if (typeof fetchFn !== 'function') return { meta: null, prodotti: [] };
  try {
    const res = await fetchFn(url);
    if (!res || !res.ok) return { meta: null, prodotti: [] };
    const json = await res.json();
    const elenco = json && Array.isArray(json.prodotti) ? json : { meta: null, prodotti: [] };
    if (usaCache) cacheElencoMinistero = elenco;
    return elenco;
  } catch (e) {
    return { meta: null, prodotti: [] };
  }
}

/**
 * Mappa numero → categorie coltura (vite, frutta, …). Una volta sola, come l'elenco.
 * @returns {{ meta?: object, colture: Record<string, string[]> }}
 */
export async function caricaColtureProdotti(opzioni = {}) {
  const usaCache = !opzioni.fetch;
  if (usaCache && cacheColtureProdotti) return cacheColtureProdotti;
  const fetchFn = opzioni.fetch || globalThis.fetch;
  const base = opzioni.basePath != null ? opzioni.basePath : baseDalBrowser();
  const url = percorsoColtureProdotti(base);
  if (typeof fetchFn !== 'function') return { colture: {} };
  try {
    const res = await fetchFn(url);
    if (!res || !res.ok) return { colture: {} };
    const json = await res.json();
    const mappa = json && json.colture && typeof json.colture === 'object'
      ? json
      : { colture: {} };
    if (usaCache) cacheColtureProdotti = mappa;
    return mappa;
  } catch (e) {
    return { colture: {} };
  }
}

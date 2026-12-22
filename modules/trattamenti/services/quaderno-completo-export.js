/**
 * Quaderno di campagna completo: stesso ordine in Excel e PDF.
 * Funzioni pure: nessun accesso a Firestore o al DOM.
 * Il Riepilogo aziendale c'è sempre; le altre sezioni solo se hanno dati nel periodo,
 * quelle omesse sono elencate nel riepilogo. Un dato assente diventa «—».
 * @module modules/trattamenti/services/quaderno-completo-export
 */

import { catastoPerForm } from '../../../core/js/terreno-catasto-form.js';
import {
  normalizzaNumeroPatentino,
  normalizzaScadenzaPatentino,
  patentinoScaduto
} from '../../../core/services/profilo-manodopera-normalize.js';
import { separaMiscelaDifesaNutrizione } from '../../../shared/js/miscela-categorie.js';
import { testoAttribuzioneOpenData } from '../../../shared/js/registro-trattamenti-fonte.js';
import { normalizeCategoriaProdottoId } from '../../magazzino/config/categorie-prodotto.js';
import { kgAzotoPerEttaro, normalizzaTipoConcime, normalizzaTitolo } from '../../magazzino/services/concime-nutrienti.js';
import { isTipoIrrigazione } from '../../orticole/models/OrticolaIrrigazione.js';
import { taraturaScaduta } from '../../parco-macchine/lib/macchina-taratura.js';
import { etichettaOperatoreLista } from '../../../shared/js/registro-operatore.js';
import { categoriaDaMappa, dataIsoRegistro, filtraRegistroUnico } from './registro-unico.js';
import {
  COLONNE_EXPORT_REGISTRO_UE,
  NOTA_EXPORT_PRIVATO,
  dataLetturaRighe,
  righeExportRegistroUe,
  testoCellaExport
} from './registro-unico-export.js';

export const TRATTINO = '—';

export const LIMITE_AZOTO_ZVN = 170;

export const NOTA_ZVN = 'Oltre 170 kg di azoto per ettaro: limite per le zone vulnerabili ai nitrati (ZVN)';

export const TIPO_CONCIME_DA_INDICARE = 'Da indicare (organico o minerale)';

/** L'ordine di questo elenco è l'ordine dei fogli. Titoli al massimo 31 caratteri (limite Excel). */
export const FOGLI_QUADERNO = Object.freeze([
  { id: 'informazioni', titolo: 'Riepilogo aziendale' },
  { id: 'trattamentiColture', titolo: 'Difesa colture' },
  { id: 'fertilizzazioneOrganica', titolo: 'Concimazione organica' },
  { id: 'fertilizzazioneMinerale', titolo: 'Concimazione minerale' },
  { id: 'irrigazioni', titolo: 'Irrigazioni' },
  { id: 'eventi', titolo: 'Lavorazioni di campo' },
  { id: 'stoccaggio', titolo: 'Magazzino prodotti' },
  { id: 'macchine', titolo: 'Macchine e tarature' },
  { id: 'operatori', titolo: 'Operai e patentini' },
  { id: 'trattamentiProdotti', titolo: 'Difesa post-raccolta' },
  { id: 'trattamentiSementi', titolo: 'Concia sementi' }
]);

export const NOTE_FOGLIO_VUOTO = Object.freeze({
  eventi: 'Nessuna lavorazione di campo nel periodo',
  trattamentiColture: 'Nessun intervento di difesa sulle colture nel periodo',
  trattamentiProdotti: 'Nessun intervento di difesa post-raccolta nel periodo',
  trattamentiSementi: 'Nessuna concia delle sementi nel periodo',
  fertilizzazioneOrganica: 'Nessuna concimazione organica nel periodo',
  fertilizzazioneMinerale: 'Nessuna concimazione minerale nel periodo',
  irrigazioni: 'Nessuna irrigazione nel periodo',
  stoccaggio: 'Nessun fitosanitario o concime in magazzino nel periodo',
  macchine: 'Nessuna irroratrice o attrezzo da tarare',
  operatori: 'Nessun operaio nei trattamenti del periodo'
});

export const NOTA_MAGAZZINO_NON_IN_USO = 'Magazzino non in uso';

export const VOCE_SEZIONI_OMESSE = 'Sezioni senza dati nel periodo (non aggiunte come fogli)';

export const TUTTE_LE_SEZIONI_CON_DATI = 'Tutte le sezioni hanno dati';

const RE_PRODOTTI_AGRICOLI = /post[\s-]?raccolta|derrat/i;
const RE_SEMENTI = /concia|sement/i;
const RE_IRRORATRICE = /irror|atomizz|nebulizz|polverizz|botte|spandiconcime|barra/i;

const CATASTO = [
  { id: 'foglio', etichetta: 'Foglio' },
  { id: 'particella', etichetta: 'Particella' },
  { id: 'subalterno', etichetta: 'Subalterno' },
  { id: 'idPcg', etichetta: 'Codice PCG' }
];

const COLONNE_EVENTI = Object.freeze([
  { id: 'data', etichetta: 'Data' },
  { id: 'terreno', etichetta: 'Terreno' },
  ...CATASTO,
  { id: 'coltura', etichetta: 'Coltura' },
  { id: 'varieta', etichetta: 'Varietà' },
  { id: 'tipoLavoro', etichetta: 'Tipo di lavoro' },
  { id: 'operatore', etichetta: 'Operatore' },
  { id: 'macchina', etichetta: 'Macchina / attrezzo' },
  { id: 'ore', etichetta: 'Ore' },
  { id: 'note', etichetta: 'Note' }
]);

/** Registro UE/AGEA con i dati catastali subito dopo l'appezzamento. */
const COLONNE_TRATTAMENTI = Object.freeze(COLONNE_EXPORT_REGISTRO_UE.reduce((out, colonna) => {
  out.push(colonna);
  if (colonna.id === 'appezzamento') out.push(...CATASTO);
  return out;
}, []));

const COLONNE_ORGANICA = Object.freeze([
  { id: 'data', etichetta: 'Data' },
  { id: 'terreno', etichetta: 'Terreno' },
  ...CATASTO,
  { id: 'coltura', etichetta: 'Coltura' },
  { id: 'superficieHa', etichetta: 'Superficie (ha)' },
  { id: 'prodotto', etichetta: 'Prodotto' },
  { id: 'quantita', etichetta: 'Quantità' },
  { id: 'unita', etichetta: 'Unità' },
  { id: 'titoloN', etichetta: 'Titolo N (%)' },
  { id: 'kgN', etichetta: 'kg N totali' },
  { id: 'kgNHa', etichetta: 'kg N/ha' },
  { id: 'operatore', etichetta: 'Operatore' },
  { id: 'note', etichetta: 'Note' }
]);

const COLONNE_MINERALE = Object.freeze([
  { id: 'data', etichetta: 'Data' },
  { id: 'terreno', etichetta: 'Terreno' },
  ...CATASTO,
  { id: 'coltura', etichetta: 'Coltura' },
  { id: 'superficieHa', etichetta: 'Superficie (ha)' },
  { id: 'prodotto', etichetta: 'Prodotto' },
  { id: 'tipo', etichetta: 'Tipo' },
  { id: 'quantita', etichetta: 'Quantità' },
  { id: 'unita', etichetta: 'Unità' },
  { id: 'titoloN', etichetta: 'Titolo N (%)' },
  { id: 'titoloP2O5', etichetta: 'Titolo P2O5 (%)' },
  { id: 'titoloK2O', etichetta: 'Titolo K2O (%)' },
  { id: 'kgN', etichetta: 'kg N totali' },
  { id: 'kgNHa', etichetta: 'kg N/ha' },
  { id: 'operatore', etichetta: 'Operatore' },
  { id: 'note', etichetta: 'Note' }
]);

const COLONNE_IRRIGAZIONI = Object.freeze([
  { id: 'data', etichetta: 'Data' },
  { id: 'terreno', etichetta: 'Terreno' },
  ...CATASTO,
  { id: 'coltura', etichetta: 'Coltura' },
  { id: 'tipoLavoro', etichetta: 'Tipo di irrigazione' },
  { id: 'volume', etichetta: 'Volume (m³)' },
  { id: 'ore', etichetta: 'Ore' },
  { id: 'operatore', etichetta: 'Operatore' },
  { id: 'note', etichetta: 'Note' }
]);

const COLONNE_GIACENZE = Object.freeze([
  { id: 'prodotto', etichetta: 'Prodotto' },
  { id: 'categoria', etichetta: 'Categoria' },
  { id: 'iniziale', etichetta: 'Giacenza a inizio periodo' },
  { id: 'carichi', etichetta: 'Carichi' },
  { id: 'scarichi', etichetta: 'Scarichi' },
  { id: 'finale', etichetta: 'Giacenza a fine periodo' },
  { id: 'unita', etichetta: 'Unità' }
]);

const COLONNE_MOVIMENTI = Object.freeze([
  { id: 'data', etichetta: 'Data' },
  { id: 'prodotto', etichetta: 'Prodotto' },
  { id: 'tipo', etichetta: 'Movimento' },
  { id: 'quantita', etichetta: 'Quantità' },
  { id: 'unita', etichetta: 'Unità' },
  { id: 'lavoro', etichetta: 'Lavoro collegato' }
]);

const COLONNE_MACCHINE = Object.freeze([
  { id: 'nome', etichetta: 'Macchina / attrezzo' },
  { id: 'tipo', etichetta: 'Tipo' },
  { id: 'attestato', etichetta: 'N. attestato taratura' },
  { id: 'controllo', etichetta: 'Ultimo controllo funzionale' },
  { id: 'scadenza', etichetta: 'Scadenza taratura' },
  { id: 'centro', etichetta: 'Centro prova' },
  { id: 'stato', etichetta: 'Stato' }
]);

const COLONNE_OPERATORI = Object.freeze([
  { id: 'nome', etichetta: 'Operatore' },
  { id: 'numero', etichetta: 'N. patentino' },
  { id: 'scadenza', etichetta: 'Scadenza patentino' },
  { id: 'stato', etichetta: 'Stato' }
]);

const COLONNE_INFORMAZIONI = Object.freeze([
  { id: 'voce', etichetta: 'Voce' },
  { id: 'valore', etichetta: 'Valore' }
]);

function testo(value) {
  return String(value == null ? '' : value).trim();
}

function numero(value) {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function arrotonda(n, cifre = 3) {
  const f = 10 ** cifre;
  return Math.round(n * f) / f;
}

/**
 * Cella pronta: numero finito resta numero, testo protetto dalle formule, vuoto → «—».
 * @param {*} value
 * @returns {number|string}
 */
export function cellaQuaderno(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : TRATTINO;
  const t = testoCellaExport(value);
  return t || TRATTINO;
}

/**
 * Data in gg/mm/aaaa, oppure «—».
 * @param {*} value
 * @returns {string}
 */
export function dataQuaderno(value) {
  const iso = dataIsoRegistro(value);
  if (!iso) return TRATTINO;
  const [y, m, d] = iso.split('-');
  return d + '/' + m + '/' + y;
}

function nelPeriodo(iso, periodo) {
  const dal = testo(periodo && periodo.inizio);
  const al = testo(periodo && periodo.fine);
  if (dal && (!iso || iso < dal)) return false;
  if (al && (!iso || iso > al)) return false;
  return true;
}

function indexById(lista) {
  const map = new Map();
  (lista || []).forEach((item) => {
    if (item && item.id != null && item.id !== '') map.set(String(item.id), item);
  });
  return map;
}

function riga(colonne, oggetto) {
  return colonne.map((colonna) => cellaQuaderno(oggetto[colonna.id]));
}

function foglio(id, colonne, righe, extra = {}) {
  const def = FOGLI_QUADERNO.find((f) => f.id === id);
  const elenco = righe || [];
  return {
    id,
    titolo: def ? def.titolo : id,
    colonne,
    intestazioni: colonne.map((colonna) => colonna.etichetta),
    righe: elenco,
    nota: extra.nota != null ? extra.nota : (elenco.length ? '' : (NOTE_FOGLIO_VUOTO[id] || '')),
    tabelleExtra: extra.tabelleExtra || [],
    chiusura: extra.chiusura || []
  };
}

function contesto(dati, meta) {
  const d = dati || {};
  const m = meta || {};
  const prodottiById = indexById(d.prodotti);
  return {
    periodo: m.periodo || {},
    oggi: m.oggi instanceof Date ? m.oggi : new Date(),
    fase3: d.fase3Visibile !== false,
    terreniById: indexById(d.terreni),
    macchineById: indexById(d.macchine),
    lavoriById: indexById(d.lavori),
    prodottiById,
    nomiPerId: d.nomiPerId || {},
    varietaPerTerreno: d.varietaPerTerreno || {},
    categoria: (nome) => categoriaDaMappa(d.categoriaPerNomeTipo, nome)
  };
}

function catastoDi(terrenoId, ctx) {
  const terreno = ctx.terreniById.get(testo(terrenoId));
  return catastoPerForm(terreno || null);
}

function nomeTerreno(terrenoId, ctx, fallback) {
  const terreno = ctx.terreniById.get(testo(terrenoId));
  return testo(terreno && terreno.nome) || testo(fallback);
}

function nomeMacchina(id, ctx) {
  const m = ctx.macchineById.get(testo(id));
  return m ? testo(m.nome || m.modello || m.targa) : '';
}

function operatore(valore, ctx) {
  const nome = etichettaOperatoreLista(valore, ctx.nomiPerId);
  return nome === TRATTINO ? '' : nome;
}

function chiaveData(a, b) {
  return String(a.dataIso || '').localeCompare(String(b.dataIso || ''));
}

/** Lavori e attività del Diario non collegate, nel periodo, senza annullati e conto terzi. */
function interventiNelPeriodo(dati, ctx) {
  const out = [];
  (dati.lavori || []).forEach((lavoro) => {
    if (!lavoro || lavoro.stato === 'annullato' || lavoro.clienteId) return;
    const dataIso = dataIsoRegistro(lavoro.dataInizio || lavoro.data);
    if (!nelPeriodo(dataIso, ctx.periodo)) return;
    out.push({
      fonte: 'lavoro',
      id: lavoro.id,
      dataIso,
      terrenoId: testo(lavoro.terrenoId),
      terrenoNome: testo(lavoro.terrenoNome),
      coltura: testo(lavoro.coltura),
      tipoLavoro: testo(lavoro.tipoLavoro || lavoro.tipo),
      operatore: lavoro.operatore || lavoro.operaioId || lavoro.operatoreMacchinaId || lavoro.caposquadraId,
      macchinaId: lavoro.macchinaId,
      attrezzoId: lavoro.attrezzoId,
      ore: numero(lavoro.oreTotali),
      note: testo(lavoro.note)
    });
  });
  (dati.attivita || []).forEach((att) => {
    if (!att || att.lavoroId || att.clienteId) return;
    const dataIso = dataIsoRegistro(att.data);
    if (!nelPeriodo(dataIso, ctx.periodo)) return;
    out.push({
      fonte: 'attivita',
      id: att.id,
      dataIso,
      terrenoId: testo(att.terrenoId),
      terrenoNome: testo(att.terrenoNome),
      coltura: testo(att.coltura),
      tipoLavoro: testo(att.tipoLavoro),
      operatore: att.operatore || att.operaioId || att.userId,
      macchinaId: att.macchinaId,
      attrezzoId: att.attrezzoId,
      ore: numero(att.oreNette) || null,
      note: testo(att.note)
    });
  });
  return out.sort(chiaveData);
}

function colturaTerreno(intervento, ctx) {
  if (intervento.coltura) return intervento.coltura;
  const terreno = ctx.terreniById.get(intervento.terrenoId);
  return testo(terreno && terreno.coltura);
}

function oggettoConCatasto(base, terrenoId, ctx) {
  return Object.assign({}, catastoDi(terrenoId, ctx), base);
}

function foglioEventi(interventi, ctx) {
  const righe = interventi
    .filter((i) => {
      if (isTipoIrrigazione(i.tipoLavoro)) return false;
      const cat = ctx.categoria(i.tipoLavoro);
      return cat !== 'trattamenti' && cat !== 'concimazione';
    })
    .map((i) => riga(COLONNE_EVENTI, oggettoConCatasto({
      data: dataQuaderno(i.dataIso),
      terreno: nomeTerreno(i.terrenoId, ctx, i.terrenoNome),
      coltura: colturaTerreno(i, ctx),
      varieta: testo(ctx.varietaPerTerreno[i.terrenoId]),
      tipoLavoro: i.tipoLavoro,
      operatore: operatore(i.operatore, ctx),
      macchina: [nomeMacchina(i.macchinaId, ctx), nomeMacchina(i.attrezzoId, ctx)].filter(Boolean).join(' + '),
      ore: i.ore,
      note: i.note
    }, i.terrenoId, ctx)));
  return foglio('eventi', COLONNE_EVENTI, righe);
}

function foglioIrrigazioni(interventi, dati, ctx) {
  const perChiave = new Map();
  (dati.irrigazioni || []).forEach((rec) => {
    if (!rec) return;
    if (rec.lavoroId) perChiave.set('lavoro:' + rec.lavoroId, rec);
    if (rec.attivitaId) perChiave.set('attivita:' + rec.attivitaId, rec);
  });
  const usati = new Set();
  const voci = interventi
    .filter((i) => isTipoIrrigazione(i.tipoLavoro))
    .map((i) => {
      const rec = perChiave.get(i.fonte + ':' + i.id) || null;
      if (rec) usati.add(rec);
      return {
        dataIso: i.dataIso,
        terrenoId: i.terrenoId,
        terrenoNome: i.terrenoNome,
        coltura: colturaTerreno(i, ctx),
        tipoLavoro: i.tipoLavoro,
        volume: rec ? numero(rec.volumeM3) : null,
        ore: i.ore,
        operatore: operatore(i.operatore, ctx),
        note: i.note || testo(rec && rec.note)
      };
    });
  (dati.irrigazioni || []).forEach((rec) => {
    if (!rec || usati.has(rec)) return;
    const dataIso = dataIsoRegistro(rec.data);
    if (!nelPeriodo(dataIso, ctx.periodo)) return;
    voci.push({
      dataIso,
      terrenoId: testo(rec.terrenoId),
      terrenoNome: '',
      coltura: '',
      tipoLavoro: testo(rec.tipoLavoro),
      volume: numero(rec.volumeM3),
      ore: null,
      operatore: '',
      note: testo(rec.note)
    });
  });
  const righe = voci.sort(chiaveData).map((v) => riga(COLONNE_IRRIGAZIONI, oggettoConCatasto({
    data: dataQuaderno(v.dataIso),
    terreno: nomeTerreno(v.terrenoId, ctx, v.terrenoNome),
    coltura: v.coltura,
    tipoLavoro: v.tipoLavoro,
    volume: v.volume,
    ore: v.ore,
    operatore: v.operatore,
    note: v.note
  }, v.terrenoId, ctx)));
  return foglio('irrigazioni', COLONNE_IRRIGAZIONI, righe);
}

/**
 * Divide le righe del registro: irrigazioni fuori, prodotti agricoli e sementi a parte,
 * quota nutrizione delle miscele verso le concimazioni.
 */
function dividiRegistro(righeRegistro, ctx) {
  const colture = [];
  const prodottiAgricoli = [];
  const sementi = [];
  const nutrizione = [];
  righeRegistro.forEach((r) => {
    if (!r || isTipoIrrigazione(r.tipoLavoro)) return;
    const prodotti = Array.isArray(r.prodotti) ? r.prodotti.filter(Boolean) : [];
    let difesa = prodotti;
    if (prodotti.length) {
      const diviso = separaMiscelaDifesaNutrizione(prodotti, ctx.prodottiById);
      difesa = diviso.difesa;
      diviso.nutrizione.forEach((p) => nutrizione.push({ origine: r, prodotto: p }));
      if (!difesa.length) return;
    }
    const voce = prodotti.length ? Object.assign({}, r, { prodotti: difesa }) : r;
    const tipo = testo(r.tipoLavoro);
    if (RE_PRODOTTI_AGRICOLI.test(tipo)) prodottiAgricoli.push(voce);
    else if (RE_SEMENTI.test(tipo)) sementi.push(voce);
    else colture.push(voce);
  });
  return { colture, prodottiAgricoli, sementi, nutrizione };
}

function foglioTrattamenti(id, righe, ctx) {
  const ordinate = righe.slice().sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')));
  const out = [];
  ordinate.forEach((r) => {
    righeExportRegistroUe([r]).forEach((oggetto) => {
      const voce = Object.assign({}, catastoDi(r.terrenoId, ctx), oggetto, {
        data: dataQuaderno(r.data)
      });
      if (!ctx.fase3) {
        voce.patentino = '';
        voce.controlloFunzionale = '';
      } else if (voce.controlloFunzionale) {
        voce.controlloFunzionale = dataQuaderno(voce.controlloFunzionale);
      }
      out.push(riga(COLONNE_TRATTAMENTI, voce));
    });
  });
  const chiusura = id === 'trattamentiColture' && righe.length
    ? [testoAttribuzioneOpenData(dataLetturaRighe(righe))]
    : [];
  return foglio(id, COLONNE_TRATTAMENTI, out, { chiusura });
}

function unitaSenzaEttaro(unita) {
  return testo(unita).replace(/\s*\/\s*ha$/i, '');
}

function quantitaEUnita(prodotto, anagrafica, superficieHa) {
  const q = numero(prodotto && prodotto.quantita);
  const unitaRiga = testo(prodotto && (prodotto.unita || prodotto.unitaDosaggio));
  if (q != null) {
    return { quantita: q, unita: testo(anagrafica && anagrafica.unitaMisura) || unitaSenzaEttaro(unitaRiga) };
  }
  const dose = numero(prodotto && (prodotto.dosaggio != null ? prodotto.dosaggio : prodotto.dosePerEttaro));
  if (dose != null && /\/\s*ha$/i.test(unitaRiga) && superficieHa != null && superficieHa > 0) {
    return { quantita: arrotonda(dose * superficieHa), unita: unitaSenzaEttaro(unitaRiga) };
  }
  return { quantita: null, unita: unitaSenzaEttaro(unitaRiga) || testo(anagrafica && anagrafica.unitaMisura) };
}

/** Una voce per prodotto. Le concimazioni senza prodotti restano, con prodotto «—». */
function vociConcimazione(dati, nutrizioneMiscele, ctx) {
  const voci = [];
  (dati.concimazioni || []).forEach((rec) => {
    if (!rec) return;
    const dataIso = dataIsoRegistro(rec.data);
    if (!nelPeriodo(dataIso, ctx.periodo)) return;
    const prodotti = Array.isArray(rec.prodotti) ? rec.prodotti.filter(Boolean) : [];
    (prodotti.length ? prodotti : [null]).forEach((p) => voci.push({ rec, dataIso, prodotto: p }));
  });
  nutrizioneMiscele.forEach(({ origine, prodotto }) => {
    voci.push({
      rec: {
        terrenoId: origine.terrenoId,
        terrenoNome: origine.terrenoNome,
        coltura: origine.coltura,
        superficieHa: origine.superficieTrattata,
        operatore: origine.operatore,
        note: origine.note
      },
      dataIso: dataIsoRegistro(origine.data),
      prodotto
    });
  });
  return voci.sort(chiaveData).map((v) => {
    const anagrafica = v.prodotto && v.prodotto.prodottoId != null
      ? ctx.prodottiById.get(String(v.prodotto.prodottoId)) || null
      : null;
    const superficieHa = numero(v.rec.superficieHa);
    const { quantita, unita } = quantitaEUnita(v.prodotto, anagrafica, superficieHa);
    const titoloN = ctx.fase3 ? normalizzaTitolo(anagrafica && anagrafica.titoloN) : null;
    const kgNHa = ctx.fase3 ? kgAzotoPerEttaro({ quantita, unita, titoloN, superficieHa }) : null;
    const kgN = ctx.fase3 ? kgAzotoPerEttaro({ quantita, unita, titoloN, superficieHa: 1 }) : null;
    return {
      tipo: normalizzaTipoConcime(anagrafica && anagrafica.tipoConcime),
      terrenoChiave: testo(v.rec.terrenoId) || testo(v.rec.terrenoNome),
      oggetto: oggettoConCatasto({
        data: dataQuaderno(v.dataIso),
        terreno: nomeTerreno(v.rec.terrenoId, ctx, v.rec.terrenoNome),
        coltura: testo(v.rec.coltura),
        superficieHa,
        prodotto: testo(v.prodotto && (v.prodotto.prodotto || v.prodotto.nome)) || testo(anagrafica && anagrafica.nome),
        quantita,
        unita,
        titoloN,
        titoloP2O5: ctx.fase3 ? normalizzaTitolo(anagrafica && anagrafica.titoloP2O5) : null,
        titoloK2O: ctx.fase3 ? normalizzaTitolo(anagrafica && anagrafica.titoloK2O) : null,
        kgN,
        kgNHa,
        operatore: operatore(v.rec.operatore, ctx),
        note: testo(v.rec.note)
      }, v.rec.terrenoId, ctx)
    };
  });
}

/** Totale kg N/ha per terreno, nell'ordine di prima comparsa. */
export function totaliAzotoPerTerreno(voci) {
  const totali = new Map();
  (voci || []).forEach((v) => {
    const chiave = v.terrenoChiave || v.oggetto.terreno;
    if (!totali.has(chiave)) totali.set(chiave, { terreno: v.oggetto.terreno, kgNHa: null });
    const kg = v.oggetto.kgNHa;
    if (typeof kg === 'number' && Number.isFinite(kg)) {
      const t = totali.get(chiave);
      t.kgNHa = arrotonda((t.kgNHa || 0) + kg, 2);
    }
  });
  return Array.from(totali.values());
}

function rigaTotale(colonne, totale, conZvn) {
  return colonne.map((colonna) => {
    if (colonna.id === 'terreno') return cellaQuaderno(totale.terreno);
    if (colonna.id === 'prodotto') return 'Totale kg N/ha nel periodo';
    if (colonna.id === 'kgNHa') return cellaQuaderno(totale.kgNHa);
    if (colonna.id === 'note') return conZvn && totale.kgNHa != null && totale.kgNHa > LIMITE_AZOTO_ZVN ? NOTA_ZVN : '';
    return '';
  });
}

function foglioFertilizzazione(id, colonne, voci, conZvn) {
  const righe = voci.map((v) => riga(colonne, v.oggetto));
  const totali = totaliAzotoPerTerreno(voci);
  totali.forEach((t) => righe.push(rigaTotale(colonne, t, conZvn)));
  const f = foglio(id, colonne, righe, { nota: voci.length ? '' : NOTE_FOGLIO_VUOTO[id] });
  f.totali = totali;
  return f;
}

function deltaMovimento(m) {
  const q = numero(m && m.quantita);
  if (q == null || q <= 0) return 0;
  if (m.tipo === 'entrata') return q;
  if (m.tipo === 'uscita') return -q;
  return 0;
}

function eProdottoRegistro(prodotto) {
  const cat = normalizeCategoriaProdottoId(prodotto && prodotto.categoria);
  return cat === 'fitofarmaci' || cat === 'fertilizzanti';
}

function etichettaLavoroMovimento(m, ctx) {
  const lavoro = m.lavoroId ? ctx.lavoriById.get(String(m.lavoroId)) : null;
  if (lavoro) {
    const parti = [testo(lavoro.tipoLavoro || lavoro.nome), nomeTerreno(lavoro.terrenoId, ctx, lavoro.terrenoNome)];
    return parti.filter(Boolean).join(' – ');
  }
  if (m.origineTrattamentoModulo) return 'Trattamento ' + testo(m.origineTrattamentoModulo);
  if (m.lavoroId || m.attivitaId) return 'Lavoro registrato';
  return '';
}

/**
 * Giacenze del periodo. Fine periodo = giacenza attuale meno i movimenti successivi;
 * inizio periodo = fine periodo meno carichi più scarichi.
 */
export function giacenzePeriodo(prodotti, movimenti, periodo) {
  const al = testo(periodo && periodo.fine);
  const perProdotto = new Map();
  (movimenti || []).forEach((m) => {
    if (!m || m.prodottoId == null) return;
    const id = String(m.prodottoId);
    if (!perProdotto.has(id)) perProdotto.set(id, []);
    perProdotto.get(id).push(m);
  });
  return (prodotti || []).filter(eProdottoRegistro).map((p) => {
    const lista = perProdotto.get(String(p.id)) || [];
    let dopo = 0;
    let carichi = 0;
    let scarichi = 0;
    lista.forEach((m) => {
      const iso = dataIsoRegistro(m.data);
      if (!iso) return;
      const delta = deltaMovimento(m);
      if (al && iso > al) dopo += delta;
      else if (nelPeriodo(iso, periodo)) {
        if (delta > 0) carichi += delta;
        else scarichi -= delta;
      }
    });
    const attuale = numero(p.giacenza) || 0;
    const finale = arrotonda(attuale - dopo);
    return {
      prodotto: p,
      iniziale: arrotonda(finale - carichi + scarichi),
      carichi: arrotonda(carichi),
      scarichi: arrotonda(scarichi),
      finale,
      movimentiNelPeriodo: lista.some((m) => nelPeriodo(dataIsoRegistro(m.data), periodo))
    };
  }).filter((g) => g.prodotto.attivo !== false || g.movimentiNelPeriodo);
}

function foglioStoccaggio(dati, ctx) {
  if (dati.magazzinoAttivo === false) {
    return foglio('stoccaggio', COLONNE_GIACENZE, [], {
      nota: NOTA_MAGAZZINO_NON_IN_USO,
      tabelleExtra: [{ titolo: 'Movimenti del periodo', colonne: COLONNE_MOVIMENTI, intestazioni: COLONNE_MOVIMENTI.map((c) => c.etichetta), righe: [] }]
    });
  }
  const giacenze = giacenzePeriodo(dati.prodotti, dati.movimenti, ctx.periodo);
  const righe = giacenze.map((g) => riga(COLONNE_GIACENZE, {
    prodotto: testo(g.prodotto.nome),
    categoria: normalizeCategoriaProdottoId(g.prodotto.categoria) === 'fertilizzanti' ? 'Fertilizzante' : 'Fitosanitario',
    iniziale: g.iniziale,
    carichi: g.carichi,
    scarichi: g.scarichi,
    finale: g.finale,
    unita: testo(g.prodotto.unitaMisura)
  }));
  const movimenti = (dati.movimenti || [])
    .map((m) => ({ m, iso: dataIsoRegistro(m && m.data), prodotto: m ? ctx.prodottiById.get(String(m.prodottoId)) : null }))
    .filter((x) => x.m && x.prodotto && eProdottoRegistro(x.prodotto) && x.iso && nelPeriodo(x.iso, ctx.periodo))
    .sort((a, b) => a.iso.localeCompare(b.iso))
    .map((x) => riga(COLONNE_MOVIMENTI, {
      data: dataQuaderno(x.iso),
      prodotto: testo(x.prodotto.nome),
      tipo: x.m.tipo === 'entrata' ? 'Carico' : (x.m.tipo === 'uscita' ? 'Scarico' : ''),
      quantita: numero(x.m.quantita),
      unita: testo(x.prodotto.unitaMisura),
      lavoro: etichettaLavoroMovimento(x.m, ctx)
    }));
  return foglio('stoccaggio', COLONNE_GIACENZE, righe, {
    tabelleExtra: [{
      titolo: 'Movimenti del periodo',
      colonne: COLONNE_MOVIMENTI,
      intestazioni: COLONNE_MOVIMENTI.map((c) => c.etichetta),
      righe: movimenti,
      nota: movimenti.length ? '' : 'Nessun movimento nel periodo'
    }]
  });
}

function haDatiTaratura(m) {
  return ['numeroAttestatoTaratura', 'scadenzaTaratura', 'centroProvaTaratura', 'dataControlloFunzionale']
    .some((k) => m[k] != null && m[k] !== '');
}

/**
 * «Valida», «Scaduta» o «Da indicare» rispetto a oggi.
 * @param {object} macchina
 * @param {Date} oggi
 * @param {boolean} [fase3]
 */
export function statoTaratura(macchina, oggi, fase3 = true) {
  if (!fase3 || !macchina || !dataIsoRegistro(macchina.scadenzaTaratura)) return 'Da indicare';
  return taraturaScaduta(macchina, oggi) ? 'Scaduta' : 'Valida';
}

function foglioMacchine(dati, macchineUsate, ctx) {
  const scelte = (dati.macchine || []).filter((m) => {
    if (!m) return false;
    if (macchineUsate.has(String(m.id))) return true;
    if (m.stato === 'dismesso') return false;
    if (haDatiTaratura(m)) return true;
    const tipo = testo(m.tipoMacchina || m.tipo).toLowerCase();
    return tipo === 'attrezzo' && RE_IRRORATRICE.test(testo(m.nome) + ' ' + testo(m.modello));
  });
  const stati = [];
  const righe = scelte
    .slice()
    .sort((a, b) => testo(a.nome).localeCompare(testo(b.nome), 'it'))
    .map((m) => {
      const stato = statoTaratura(m, ctx.oggi, ctx.fase3);
      stati.push(stato);
      const tipo = testo(m.tipoMacchina || m.tipo).toLowerCase();
      return riga(COLONNE_MACCHINE, {
        nome: testo(m.nome || m.modello || m.targa),
        tipo: tipo === 'trattore' ? 'Trattore' : (tipo === 'attrezzo' ? 'Attrezzo' : tipo),
        attestato: ctx.fase3 ? testo(m.numeroAttestatoTaratura) : '',
        controllo: ctx.fase3 ? dataQuaderno(m.dataControlloFunzionale) : '',
        scadenza: ctx.fase3 ? dataQuaderno(m.scadenzaTaratura) : '',
        centro: ctx.fase3 ? testo(m.centroProvaTaratura) : '',
        stato
      });
    });
  const f = foglio('macchine', COLONNE_MACCHINE, righe);
  f.scadute = stati.filter((s) => s === 'Scaduta').length;
  return f;
}

/**
 * «Valido», «Scaduto» o «Da indicare» rispetto a oggi.
 * @param {{ numeroPatentino?: unknown, scadenzaPatentino?: unknown }} operaio
 * @param {Date} oggi
 * @param {boolean} [fase3]
 */
export function statoPatentino(operaio, oggi, fase3 = true) {
  if (!fase3 || !operaio) return 'Da indicare';
  const numeroP = normalizzaNumeroPatentino(operaio.numeroPatentino);
  const scadenza = normalizzaScadenzaPatentino(operaio.scadenzaPatentino);
  if (!numeroP || !scadenza) return 'Da indicare';
  return patentinoScaduto(scadenza, oggi) ? 'Scaduto' : 'Valido';
}

function foglioOperatori(dati, righeTrattamenti, ctx) {
  const perNome = new Map();
  const aggiungi = (nome, extra) => {
    const pulito = testo(nome);
    if (!pulito) return;
    const chiave = pulito.toLowerCase();
    const voce = perNome.get(chiave) || { nome: pulito, numeroPatentino: null, scadenzaPatentino: null };
    if (extra.numeroPatentino && !voce.numeroPatentino) voce.numeroPatentino = extra.numeroPatentino;
    if (extra.scadenzaPatentino && !voce.scadenzaPatentino) voce.scadenzaPatentino = extra.scadenzaPatentino;
    perNome.set(chiave, voce);
  };
  const operaiPerNome = new Map();
  (dati.operai || []).forEach((o) => {
    if (!o) return;
    const nome = testo(o.nome) || operatore(o.id, ctx);
    if (nome) operaiPerNome.set(nome.toLowerCase(), o);
  });
  righeTrattamenti.forEach((r) => {
    const nome = operatore(r.operatore, ctx);
    const o = operaiPerNome.get(nome.toLowerCase()) || {};
    const fase3 = r.fase3 || {};
    aggiungi(nome, {
      numeroPatentino: normalizzaNumeroPatentino(o.numeroPatentino) || normalizzaNumeroPatentino(fase3.patentinoOperatore || fase3.numeroPatentino),
      scadenzaPatentino: normalizzaScadenzaPatentino(o.scadenzaPatentino)
    });
  });
  operaiPerNome.forEach((o, chiave) => {
    if (!normalizzaNumeroPatentino(o.numeroPatentino)) return;
    aggiungi(perNome.has(chiave) ? perNome.get(chiave).nome : (testo(o.nome) || operatore(o.id, ctx)), {
      numeroPatentino: normalizzaNumeroPatentino(o.numeroPatentino),
      scadenzaPatentino: normalizzaScadenzaPatentino(o.scadenzaPatentino)
    });
  });
  const stati = [];
  const righe = Array.from(perNome.values())
    .sort((a, b) => a.nome.localeCompare(b.nome, 'it'))
    .map((v) => {
      const stato = statoPatentino(v, ctx.oggi, ctx.fase3);
      stati.push(stato);
      return riga(COLONNE_OPERATORI, {
        nome: v.nome,
        numero: ctx.fase3 ? v.numeroPatentino : '',
        scadenza: ctx.fase3 ? dataQuaderno(v.scadenzaPatentino) : '',
        stato
      });
    });
  const f = foglio('operatori', COLONNE_OPERATORI, righe);
  f.scaduti = stati.filter((s) => s === 'Scaduto').length;
  return f;
}

function testoSezioniOmesse(omesse, magazzinoAttivo) {
  if (omesse.length) return omesse.join(', ');
  return magazzinoAttivo ? TUTTE_LE_SEZIONI_CON_DATI : 'Tutte le altre sezioni hanno dati';
}

function foglioInformazioni(dati, meta, conteggi, sezioni) {
  const azienda = dati.azienda || {};
  const periodo = (meta && meta.periodo) || {};
  const voci = [
    ['Ragione sociale', azienda.ragioneSociale],
    ['CUAA', azienda.cuaa],
    ['Partita IVA', azienda.partitaIva],
    ['Indirizzo', azienda.indirizzo],
    ['Periodo', testo(periodo.etichetta) || [dataQuaderno(periodo.inizio), dataQuaderno(periodo.fine)].join(' – ')],
    ['Data di generazione', dataQuaderno((meta && meta.dataGenerazione) || (meta && meta.oggi))],
    [VOCE_SEZIONI_OMESSE, testoSezioniOmesse(sezioni.omesse, sezioni.magazzinoAttivo)]
  ];
  if (!sezioni.magazzinoAttivo) voci.push(['Magazzino prodotti', NOTA_MAGAZZINO_NON_IN_USO]);
  voci.push(
    ['Interventi di difesa sulle colture', conteggi.trattamenti],
    ['Interventi di difesa post-raccolta', conteggi.trattamentiProdotti],
    ['Conce delle sementi', conteggi.trattamentiSementi],
    ['Lavorazioni di campo', conteggi.eventi],
    ['Concimazioni', conteggi.concimazioni],
    ['Fertilizzanti senza tipo (organico o minerale da indicare)', conteggi.senzaTipo],
    ['kg di azoto organico per ettaro, massimo per terreno', conteggi.maxKgNHa],
    ['Terreni oltre 170 kg di azoto organico per ettaro', conteggi.terreniOltreZvn],
    ['Irrigazioni', conteggi.irrigazioni],
    ['Macchine con taratura scaduta', conteggi.tarature],
    ['Patentini scaduti', conteggi.patentini]
  );
  return foglio('informazioni', COLONNE_INFORMAZIONI, voci.map(([voce, valore]) => [voce, cellaQuaderno(valore)]), {
    nota: '',
    chiusura: [NOTA_EXPORT_PRIVATO]
  });
}

/**
 * @param {{ azienda?: object, terreni?: object[], lavori?: object[], attivita?: object[], righeRegistro?: object[],
 *   concimazioni?: object[], prodotti?: object[], movimenti?: object[], macchine?: object[], operai?: object[],
 *   irrigazioni?: object[], categoriaPerNomeTipo?: object, nomiPerId?: object, varietaPerTerreno?: object,
 *   fase3Visibile?: boolean, magazzinoAttivo?: boolean }} dati
 * @param {{ periodo?: { inizio?: string, fine?: string, etichetta?: string }, dataGenerazione?: Date|string, oggi?: Date }} meta
 * @returns {{ fogli: object[], omesse: string[] }} omesse = titoli delle sezioni senza dati, nell'ordine dei fogli
 */
export function costruisciQuadernoCompleto(dati, meta) {
  const d = dati || {};
  const ctx = contesto(d, meta);
  const registro = filtraRegistroUnico(d.righeRegistro || [], {
    dal: testo(ctx.periodo.inizio),
    al: testo(ctx.periodo.fine)
  });
  const interventi = interventiNelPeriodo(d, ctx);
  const diviso = dividiRegistro(registro, ctx);
  const voci = vociConcimazione(d, diviso.nutrizione, ctx);
  const organiche = voci.filter((v) => v.tipo === 'organico');
  const minerali = voci.filter((v) => v.tipo !== 'organico').map((v) => {
    v.oggetto.tipo = v.tipo === 'minerale' ? 'Minerale' : TIPO_CONCIME_DA_INDICARE;
    return v;
  });
  const macchineUsate = new Set(registro.map((r) => testo(r.macchinaId)).filter(Boolean));

  const eventi = foglioEventi(interventi, ctx);
  const trattamenti = foglioTrattamenti('trattamentiColture', diviso.colture, ctx);
  const prodottiAgricoli = foglioTrattamenti('trattamentiProdotti', diviso.prodottiAgricoli, ctx);
  const sementi = foglioTrattamenti('trattamentiSementi', diviso.sementi, ctx);
  const organica = foglioFertilizzazione('fertilizzazioneOrganica', COLONNE_ORGANICA, organiche, true);
  const minerale = foglioFertilizzazione('fertilizzazioneMinerale', COLONNE_MINERALE, minerali, false);
  const irrigazioni = foglioIrrigazioni(interventi, d, ctx);
  const stoccaggio = foglioStoccaggio(d, ctx);
  const macchine = foglioMacchine(d, macchineUsate, ctx);
  const operatori = foglioOperatori(d, diviso.colture.concat(diviso.prodottiAgricoli, diviso.sementi), ctx);

  const magazzinoAttivo = d.magazzinoAttivo !== false;
  const sezioni = [
    { foglio: trattamenti, conDati: trattamenti.righe.length > 0 },
    { foglio: organica, conDati: organiche.length > 0 },
    { foglio: minerale, conDati: minerali.length > 0 },
    { foglio: irrigazioni, conDati: irrigazioni.righe.length > 0 },
    { foglio: eventi, conDati: eventi.righe.length > 0 },
    {
      foglio: stoccaggio,
      conDati: magazzinoAttivo && (stoccaggio.righe.length > 0 || stoccaggio.tabelleExtra.some((t) => t.righe.length > 0))
    },
    { foglio: macchine, conDati: macchine.righe.length > 0 },
    { foglio: operatori, conDati: operatori.righe.length > 0 },
    { foglio: prodottiAgricoli, conDati: prodottiAgricoli.righe.length > 0 },
    { foglio: sementi, conDati: sementi.righe.length > 0 }
  ].sort((a, b) => posizioneFoglio(a.foglio.id) - posizioneFoglio(b.foglio.id));
  const omesse = sezioni
    .filter((s) => !s.conDati && !(s.foglio.id === 'stoccaggio' && !magazzinoAttivo))
    .map((s) => s.foglio.titolo);

  const valoriTotali = organica.totali.map((t) => t.kgNHa).filter((n) => typeof n === 'number');
  const informazioni = foglioInformazioni(d, meta, {
    eventi: eventi.righe.length,
    trattamenti: diviso.colture.length,
    trattamentiProdotti: diviso.prodottiAgricoli.length,
    trattamentiSementi: diviso.sementi.length,
    concimazioni: voci.length,
    senzaTipo: voci.filter((v) => v.tipo == null).length,
    maxKgNHa: valoriTotali.length ? Math.max(...valoriTotali) : null,
    terreniOltreZvn: valoriTotali.filter((n) => n > LIMITE_AZOTO_ZVN).length,
    irrigazioni: irrigazioni.righe.length,
    tarature: macchine.scadute,
    patentini: operatori.scaduti
  }, { omesse, magazzinoAttivo });

  return {
    fogli: [informazioni].concat(sezioni.filter((s) => s.conDati).map((s) => s.foglio)),
    omesse
  };
}

function posizioneFoglio(id) {
  return FOGLI_QUADERNO.findIndex((f) => f.id === id);
}

/**
 * Nome file senza estensione: quaderno-di-campagna-<azienda>-<periodo>.
 * @param {string} azienda
 * @param {string} periodo
 */
export function nomeFileQuaderno(azienda, periodo) {
  const slug = (s) => testo(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return ['quaderno-di-campagna', slug(azienda), slug(periodo)].filter(Boolean).join('-');
}

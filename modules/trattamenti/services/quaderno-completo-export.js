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
import { isTipoIrrigazione, volumeM3DaRecord } from '../../orticole/models/OrticolaIrrigazione.js';
import { taraturaScaduta } from '../../parco-macchine/lib/macchina-taratura.js';
import { etichettaOperatoreLista } from '../../../shared/js/registro-operatore.js';
import { categoriaDaMappa, dataIsoRegistro, filtraRegistroUnico } from './registro-unico.js';
import { isLavoroEseguitoPerRegistro, indiceMovimentiUscitaPerLavoro } from '../../../shared/js/riga-registro-da-lavoro.js';
import { eLavoroContoTerzi } from '../../../shared/js/lavoro-conto-terzi.js';
import {
  quantitaLetturaComeScarico,
  superficieComeScarico
} from '../../../shared/js/quantita-come-scarico.js';
import { oreQuadernoPerLavoro } from '../../../shared/js/ore-quaderno.js';
import { pulisciNoteDaIdTecnici } from '../../../shared/js/note-agricole.js';
import { colturaSchedaDaTerreno } from '../../../core/config/registro-trattamenti-specie.js';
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

/** Patentini e tarature diventano «In scadenza» quando mancano questi giorni o meno (calendario, festivi inclusi). */
export const GIORNI_PREAVVISO_SCADENZA = 30;

export const ETICHETTA_TOTALE_PER_ETTARO = 'Totale per ettaro nel periodo';

export const STATO_TARATURA_NON_RICHIESTA = 'Non richiesta';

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
  stoccaggio: 'Nessun fitosanitario, concime o semente in magazzino nel periodo',
  macchine: 'Nessuna irroratrice o attrezzo da tarare',
  operatori: 'Nessun operaio nei trattamenti del periodo'
});

export const NOTA_MAGAZZINO_NON_IN_USO = 'Magazzino non in uso';

export const VOCE_SEZIONI_OMESSE = 'Sezioni senza dati nel periodo (non aggiunte come fogli)';

export const TUTTE_LE_SEZIONI_CON_DATI = 'Tutte le sezioni hanno dati';

export const VOCE_IRRIGAZIONI_SENZA_VOLUME = 'Irrigazioni senza volume d\'acqua';

export const VOCE_DA_SISTEMARE = 'Da sistemare';

export const TESTO_SISTEMA_TIPO_CONCIME = 'Indicare organico o minerale nel prodotto in Magazzino oppure usare il tipo di lavoro «Concimazione organica» / «Concimazione minerale»';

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
  { id: 'note', etichetta: 'Note' },
  { id: 'seme', etichetta: 'Seme' }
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
  { id: 'kgP2O5Ha', etichetta: 'kg P2O5/ha' },
  { id: 'kgK2OHa', etichetta: 'kg K2O/ha' },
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
  { id: 'kgP2O5Ha', etichetta: 'kg P2O5/ha' },
  { id: 'kgK2OHa', etichetta: 'kg K2O/ha' },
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
  return colonne.map((colonna) => {
    if (colonna.id === 'seme' && (oggetto[colonna.id] == null || oggetto[colonna.id] === '')) return '';
    return cellaQuaderno(oggetto[colonna.id]);
  });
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
    campagneById: indexById([].concat(d.campagneSeminativo || [], d.campagneOrticole || [])),
    macchineById: indexById(d.macchine),
    lavoriById: indexById(d.lavori),
    prodottiById,
    movimentiByLavoroId: indiceMovimentiUscitaPerLavoro(d.movimenti, d.prodotti),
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

/** Lavori e attività del Diario non collegate, nel periodo, solo lavori eseguiti e senza conto terzi. */
function eProdottoSemente(prodotto, ctx) {
  if (!prodotto) return false;
  const anag = prodotto.prodottoId != null && ctx && ctx.prodottiById
    ? ctx.prodottiById.get(String(prodotto.prodottoId))
    : null;
  const cat = normalizeCategoriaProdottoId(
    (anag && anag.categoria) || prodotto.categoria || prodotto.categoriaProdotto
  );
  return cat === 'sementi';
}

function unitaSeme(prodotto, anag) {
  const u = testo((anag && anag.unitaMisura) || prodotto.unita || prodotto.unitaMisura || prodotto.unitaDosaggio);
  return u.replace(/\s*\/\s*ha$/i, '') || 'kg';
}

function testoNumeroIt(n) {
  if (n == null || !Number.isFinite(Number(n))) return '';
  return String(arrotonda(Number(n), 3)).replace('.', ',');
}

function voceSemeTesto(nome, quantita, unita, dose) {
  const parti = [testo(nome) + ':'];
  if (quantita != null) parti.push(testoNumeroIt(quantita) + ' ' + unita);
  if (dose != null) parti.push('(' + testoNumeroIt(dose) + ' ' + unita + '/ha)');
  return parti.join(' ').replace(':(', ': (');
}

function semiDaMovimenti(movimenti, ctx) {
  const perChiave = new Map();
  (movimenti || []).forEach((m) => {
    if (!m) return;
    const prod = m.prodottoId != null && ctx.prodottiById
      ? ctx.prodottiById.get(String(m.prodottoId))
      : null;
    if (!eProdottoSemente({ prodottoId: m.prodottoId, categoria: (prod && prod.categoria) || m.categoria }, ctx)
      && !(prod && normalizeCategoriaProdottoId(prod.categoria) === 'sementi')) return;
    const tipo = String(m.tipo || '').toLowerCase();
    const q = numero(m.quantita);
    if (q == null) return;
    const chiave = m.prodottoId != null ? 'id:' + String(m.prodottoId) : 'nome:' + testo(m.prodotto || m.nome).toLowerCase();
    if (!perChiave.has(chiave)) {
      perChiave.set(chiave, {
        prodottoId: m.prodottoId || null,
        nome: testo((prod && prod.nome) || m.prodotto || m.nomeProdotto || m.nome),
        quantita: 0,
        unita: unitaSeme(m, prod),
        dose: null
      });
    }
    const row = perChiave.get(chiave);
    if (tipo === 'uscita' || tipo === 'scarico') row.quantita += q;
    else if (tipo === 'entrata' || tipo === 'storno') row.quantita -= q;
  });
  return [...perChiave.values()].filter((r) => r.quantita > 0);
}

function semiDaMiscela(entity, ctx, movimenti) {
  const prodotti = entity && entity.miscelaPrevista && Array.isArray(entity.miscelaPrevista.prodotti)
    ? entity.miscelaPrevista.prodotti
    : [];
  const terreno = entity && entity.terrenoId && ctx.terreniById
    ? ctx.terreniById.get(String(entity.terrenoId))
    : null;
  const superficie = superficieComeScarico(entity, terreno);
  return prodotti.filter((p) => eProdottoSemente(p, ctx)).map((p) => {
    const anag = p.prodottoId != null ? ctx.prodottiById.get(String(p.prodottoId)) : null;
    const dose = numero(p.dosePerEttaro != null ? p.dosePerEttaro : p.dosaggio);
    const quantita = quantitaLetturaComeScarico(p, {
      lavoro: entity,
      terreno,
      movimenti,
      superficieHa: superficie
    });
    return {
      prodottoId: p.prodottoId || null,
      nome: testo((anag && anag.nome) || p.nome || p.prodotto),
      quantita,
      unita: unitaSeme(p, anag),
      dose
    };
  }).filter((r) => r.nome);
}

function testoSemeIntervento(entity, ctx, movimenti) {
  const daScarico = semiDaMovimenti(movimenti, ctx);
  const daPrevisto = semiDaMiscela(entity, ctx, movimenti);
  const usati = daScarico.length ? daScarico : daPrevisto;
  if (!usati.length) return '';
  return usati.map((s) => {
    const previsto = daPrevisto.find((p) => (s.prodottoId && p.prodottoId && String(s.prodottoId) === String(p.prodottoId))
      || (s.nome && p.nome && s.nome.toLowerCase() === p.nome.toLowerCase()));
    const dose = (previsto && previsto.dose) != null ? previsto.dose : s.dose;
    return voceSemeTesto(s.nome, s.quantita, s.unita, dose);
  }).join('; ');
}

function interventiNelPeriodo(dati, ctx) {
  const out = [];
  const movimentiByLavoroId = indiceMovimentiUscitaPerLavoro(dati.movimenti, dati.prodotti);
  (dati.lavori || []).forEach((lavoro) => {
    if (!lavoro || !isLavoroEseguitoPerRegistro(lavoro, {
      movimenti: movimentiByLavoroId.get(String(lavoro.id)) || []
    }) || eLavoroContoTerzi(lavoro, dati.terreni)) return;
    const dataIso = dataIsoRegistro(lavoro.dataInizio || lavoro.data);
    if (!nelPeriodo(dataIso, ctx.periodo)) return;
    const movimenti = movimentiByLavoroId.get(String(lavoro.id)) || [];
    out.push({
      fonte: 'lavoro',
      id: lavoro.id,
      dataIso,
      terrenoId: testo(lavoro.terrenoId),
      terrenoNome: testo(lavoro.terrenoNome),
      campagnaId: testo(lavoro.campagnaId),
      coltura: testo(lavoro.coltura),
      tipoLavoro: testo(lavoro.tipoLavoro || lavoro.tipo),
      operatore: lavoro.operatore || lavoro.operaioId || lavoro.operatoreMacchinaId || lavoro.caposquadraId,
      macchinaId: lavoro.macchinaId,
      attrezzoId: lavoro.attrezzoId,
      ore: oreQuadernoPerLavoro(lavoro, dati.oreValidatePerLavoroId),
      volumeM3: volumeM3DaRecord(lavoro),
      note: pulisciNoteDaIdTecnici(testo(lavoro.note)),
      seme: testoSemeIntervento(lavoro, ctx, movimenti)
    });
  });
  (dati.attivita || []).forEach((att) => {
    if (!att || att.lavoroId || eLavoroContoTerzi(att, dati.terreni)) return;
    const dataIso = dataIsoRegistro(att.data);
    if (!nelPeriodo(dataIso, ctx.periodo)) return;
    const movimenti = att.id && movimentiByLavoroId.get(String(att.id))
      ? movimentiByLavoroId.get(String(att.id))
      : [];
    out.push({
      fonte: 'attivita',
      id: att.id,
      dataIso,
      terrenoId: testo(att.terrenoId),
      terrenoNome: testo(att.terrenoNome),
      campagnaId: testo(att.campagnaId),
      coltura: testo(att.coltura),
      tipoLavoro: testo(att.tipoLavoro),
      operatore: att.operatore || att.operatoreId || att.operaioId || att.userId || att.creatoDa,
      macchinaId: att.macchinaId,
      attrezzoId: att.attrezzoId,
      ore: numero(att.oreNette) || null,
      volumeM3: volumeM3DaRecord(att),
      note: pulisciNoteDaIdTecnici(testo(att.note)),
      seme: testoSemeIntervento(att, ctx, movimenti)
    });
  });
  return out.sort(chiaveData);
}

function colturaTerreno(intervento, ctx) {
  if (intervento.coltura) return intervento.coltura;
  const campagna = intervento.campagnaId && ctx.campagneById
    ? ctx.campagneById.get(String(intervento.campagnaId))
    : null;
  const colturaDaCampagna = testo(campagna && (campagna.colturaNome || campagna.coltura || campagna.nome));
  if (colturaDaCampagna) return colturaDaCampagna;
  const terreno = ctx.terreniById.get(intervento.terrenoId);
  return testo(terreno && terreno.coltura) || (terreno ? (colturaSchedaDaTerreno(terreno) || '') : '');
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
      note: i.note,
      seme: i.seme || ''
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
      const delRecord = volumeM3DaRecord(rec);
      return {
        dataIso: i.dataIso,
        terrenoId: i.terrenoId,
        terrenoNome: i.terrenoNome,
        coltura: colturaTerreno(i, ctx),
        tipoLavoro: i.tipoLavoro,
        volume: delRecord != null ? delRecord : i.volumeM3,
        ore: i.ore,
        operatore: operatore(i.operatore, ctx),
        note: pulisciNoteDaIdTecnici(i.note || testo(rec && rec.note))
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
      volume: volumeM3DaRecord(rec),
      ore: null,
      operatore: '',
      note: pulisciNoteDaIdTecnici(testo(rec.note))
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
  const f = foglio('irrigazioni', COLONNE_IRRIGAZIONI, righe);
  f.senzaVolume = voci.filter((v) => v.volume == null).length;
  return f;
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
    // Le concimazioni del Quaderno arrivano solo da dati.concimazioni.
    if (testo(r.tipoRiga).toLowerCase() === 'concimazione') return;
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

/** Stessi prodotti, nello stesso ordine, delle righe di righeExportRegistroUe. */
function prodottiConScheda(r) {
  return r.haRecord === true && Array.isArray(r.prodotti) ? r.prodotti.filter(Boolean) : [];
}

/** Il numero salvato nella riga vince; se manca, quello del prodotto in Magazzino. */
function numeroRegistrazioneDaAnagrafica(prodotto, ctx) {
  if (!prodotto || prodotto.prodottoId == null || prodotto.prodottoId === '') return '';
  const anagrafica = ctx.prodottiById.get(String(prodotto.prodottoId));
  return testo(anagrafica && anagrafica.numeroRegistrazione);
}

function foglioTrattamenti(id, righe, ctx) {
  const ordinate = righe.slice().sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')));
  const out = [];
  const senzaNumero = new Set();
  ordinate.forEach((r) => {
    const prodotti = prodottiConScheda(r);
    righeExportRegistroUe([r]).forEach((oggetto, i) => {
      const voce = Object.assign({}, catastoDi(r.terrenoId, ctx), oggetto, {
        data: dataQuaderno(r.data)
      });
      if (!voce.numeroRegistrazione) voce.numeroRegistrazione = numeroRegistrazioneDaAnagrafica(prodotti[i], ctx);
      if (!voce.numeroRegistrazione && voce.prodotto) senzaNumero.add(voce.prodotto.toLowerCase());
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
  const f = foglio(id, COLONNE_TRATTAMENTI, out, { chiusura });
  f.senzaNumero = senzaNumero;
  return f;
}

function unitaSenzaEttaro(unita) {
  return testo(unita).replace(/\s*\/\s*ha$/i, '');
}

function quantitaEUnita(prodotto, anagrafica, superficieHa, extra = {}) {
  const unitaRiga = testo(prodotto && (prodotto.unita || prodotto.unitaDosaggio));
  const unita = testo(anagrafica && anagrafica.unitaMisura) || unitaSenzaEttaro(unitaRiga);
  const corretta = quantitaLetturaComeScarico(prodotto, {
    lavoro: extra.lavoro || null,
    terreno: extra.terreno || null,
    movimenti: extra.movimenti || [],
    superficieHa
  });
  if (corretta != null) return { quantita: corretta, unita };
  const q = numero(prodotto && prodotto.quantita);
  if (q != null) {
    return { quantita: q, unita };
  }
  const dose = numero(prodotto && (prodotto.dosaggio != null ? prodotto.dosaggio : prodotto.dosePerEttaro));
  if (dose != null && /\/\s*ha$/i.test(unitaRiga) && superficieHa != null && superficieHa > 0) {
    return { quantita: arrotonda(dose * superficieHa), unita: unitaSenzaEttaro(unitaRiga) };
  }
  return { quantita: null, unita: unita || testo(anagrafica && anagrafica.unitaMisura) };
}

/** Riga prodotto vuota (nessun prodotto scelto, nessun nome, nessuna quantità): non è una concimazione. */
function eProdottoConcimazione(p) {
  if (!p || typeof p !== 'object') return false;
  const cat = String(p.categoria || p.categoriaProdotto || '').toLowerCase();
  if (cat === 'carburante' || cat === 'carburanti') return false;
  const nome = testo(p.prodotto || p.nome).toLowerCase();
  if (nome.includes('gasolio') || nome.includes('carburante')) return false;
  return testo(p.prodottoId) !== '' || testo(p.prodotto || p.nome) !== '' || numero(p.quantita) != null;
}

/** Se il prodotto non dice il tipo, lo dice il tipo di lavoro («Concimazione organica»). */
export function tipoConcimeDaLavoro(tipoLavoro) {
  const t = testo(tipoLavoro).toLowerCase();
  if (/organic/.test(t)) return 'organico';
  if (/minerale/.test(t)) return 'minerale';
  return null;
}

/** Ettari con al massimo 4 decimali, come formatEttari. */
const DECIMALI_ETTARI = 4;

/** Superficie della concimazione; se manca o è 0, quella del terreno. Altrimenti nessun valore. */
function superficieConcimazione(rec, ctx) {
  if (rec && rec.completatoTramiteRipresaId) {
    const prima = numero(rec.superficieEseguitaPrimaRipresa);
    if (prima != null && prima > 0) return arrotonda(prima, DECIMALI_ETTARI);
  }
  const propria = numero(rec.superficieHa);
  if (propria != null && propria > 0) return arrotonda(propria, DECIMALI_ETTARI);
  const terreno = ctx.terreniById.get(testo(rec.terrenoId));
  const delTerreno = numero(terreno && terreno.superficie);
  return delTerreno != null && delTerreno > 0 ? arrotonda(delTerreno, DECIMALI_ETTARI) : null;
}

/** Una voce per prodotto. Le concimazioni senza prodotti restano, con prodotto «—». */
function vociConcimazione(dati, nutrizioneMiscele, ctx) {
  const voci = [];
  (dati.concimazioni || []).forEach((rec) => {
    if (!rec) return;
    const dataIso = dataIsoRegistro(rec.data);
    if (!nelPeriodo(dataIso, ctx.periodo)) return;
    const prodotti = Array.isArray(rec.prodotti) ? rec.prodotti.filter(eProdottoConcimazione) : [];
    (prodotti.length ? prodotti : [null]).forEach((p) => voci.push({ rec, dataIso, prodotto: p }));
  });
  nutrizioneMiscele.forEach(({ origine, prodotto }) => {
    if (!origine || testo(origine.tipoRiga).toLowerCase() === 'concimazione') return;
    voci.push({
      rec: {
        id: origine.id,
        terrenoId: origine.terrenoId,
        terrenoNome: origine.terrenoNome,
        coltura: origine.coltura,
        superficieHa: origine.superficieTrattata,
        operatore: origine.operatore,
        note: origine.note,
        tipoLavoro: origine.tipoLavoro
      },
      dataIso: dataIsoRegistro(origine.data),
      prodotto
    });
  });
  const viste = new Set();
  const uniche = [];
  voci.forEach((voce) => {
    const id = testo(voce.rec && voce.rec.id);
    if (id) {
      const prodotto = voce.prodotto || {};
      const chiave = id + '::' + testo(prodotto.prodottoId || prodotto.prodotto || prodotto.nome);
      if (viste.has(chiave)) return;
      viste.add(chiave);
    }
    uniche.push(voce);
  });
  return uniche.sort(chiaveData).map((v) => {
    const anagrafica = v.prodotto && v.prodotto.prodottoId != null
      ? ctx.prodottiById.get(String(v.prodotto.prodottoId)) || null
      : null;
    const superficieHa = superficieConcimazione(v.rec, ctx);
    const lavoroId = testo(v.rec && (v.rec.lavoroId || String(v.rec.id || '').replace(/^lavoro:/, '')));
    const movimenti = lavoroId && ctx.movimentiByLavoroId
      ? (ctx.movimentiByLavoroId.get(lavoroId) || [])
      : [];
    const { quantita, unita } = quantitaEUnita(v.prodotto, anagrafica, superficieHa, {
      lavoro: v.rec,
      terreno: ctx.terreniById.get(testo(v.rec && v.rec.terrenoId)),
      movimenti
    });
    const titolo = (chiave) => (ctx.fase3 ? normalizzaTitolo(anagrafica && anagrafica[chiave]) : null);
    const titoloN = titolo('titoloN');
    const titoloP2O5 = titolo('titoloP2O5');
    const titoloK2O = titolo('titoloK2O');
    const perEttaro = (t) => (ctx.fase3 ? kgAzotoPerEttaro({ quantita, unita, titoloN: t, superficieHa }) : null);
    return {
      tipo: normalizzaTipoConcime(anagrafica && anagrafica.tipoConcime) || tipoConcimeDaLavoro(v.rec.tipoLavoro),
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
        titoloP2O5,
        titoloK2O,
        kgN: ctx.fase3 ? kgAzotoPerEttaro({ quantita, unita, titoloN, superficieHa: 1 }) : null,
        kgNHa: perEttaro(titoloN),
        kgP2O5Ha: perEttaro(titoloP2O5),
        kgK2OHa: perEttaro(titoloK2O),
        operatore: operatore(v.rec.operatore, ctx),
        note: pulisciNoteDaIdTecnici(testo(v.rec.note))
      }, v.rec.terrenoId, ctx)
    };
  });
}

const CHIAVI_TOTALI_PER_ETTARO = ['kgNHa', 'kgP2O5Ha', 'kgK2OHa'];

/** Totali kg/ha (N, P2O5, K2O) per terreno, nell'ordine di prima comparsa. */
export function totaliAzotoPerTerreno(voci) {
  const totali = new Map();
  (voci || []).forEach((v) => {
    const chiave = v.terrenoChiave || v.oggetto.terreno;
    if (!totali.has(chiave)) totali.set(chiave, { terreno: v.oggetto.terreno, kgNHa: null, kgP2O5Ha: null, kgK2OHa: null });
    const t = totali.get(chiave);
    CHIAVI_TOTALI_PER_ETTARO.forEach((k) => {
      const kg = v.oggetto[k];
      if (typeof kg === 'number' && Number.isFinite(kg)) t[k] = arrotonda((t[k] || 0) + kg, 2);
    });
  });
  return Array.from(totali.values());
}

function rigaTotale(colonne, totale, conZvn) {
  return colonne.map((colonna) => {
    if (colonna.id === 'terreno') return cellaQuaderno(totale.terreno);
    if (colonna.id === 'prodotto') return ETICHETTA_TOTALE_PER_ETTARO;
    if (CHIAVI_TOTALI_PER_ETTARO.includes(colonna.id)) return cellaQuaderno(totale[colonna.id]);
    if (colonna.id === 'note') return conZvn && totale.kgNHa != null && totale.kgNHa > LIMITE_AZOTO_ZVN ? NOTA_ZVN : '';
    return '';
  });
}

/** I totali per ettaro contano solo le voci di `vociTotali` (di norma tutte). */
function foglioFertilizzazione(id, colonne, voci, conZvn, vociTotali = voci) {
  const righe = voci.map((v) => riga(colonne, v.oggetto));
  const totali = totaliAzotoPerTerreno(vociTotali);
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
  return cat === 'fitofarmaci' || cat === 'fertilizzanti' || cat === 'sementi';
}

function etichettaCategoriaMagazzino(prodotto) {
  const cat = normalizeCategoriaProdottoId(prodotto && prodotto.categoria);
  if (cat === 'fertilizzanti') return 'Fertilizzante';
  if (cat === 'sementi') return 'Semente';
  return 'Fitosanitario';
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
    categoria: etichettaCategoriaMagazzino(g.prodotto),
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
 * Vero se la scadenza (yyyy-mm-dd) cade da oggi a GIORNI_PREAVVISO_SCADENZA giorni di calendario.
 * @param {string} iso
 * @param {Date} oggi
 * @returns {boolean}
 */
export function inScadenza(iso, oggi) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(testo(iso));
  if (!m || !(oggi instanceof Date)) return false;
  const scadenza = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const giorno = Date.UTC(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
  const giorni = Math.round((scadenza - giorno) / 86400000);
  return giorni >= 0 && giorni <= GIORNI_PREAVVISO_SCADENZA;
}

/**
 * «Valida», «In scadenza», «Scaduta» o «Da indicare» rispetto a oggi.
 * @param {object} macchina
 * @param {Date} oggi
 * @param {boolean} [fase3]
 */
export function statoTaratura(macchina, oggi, fase3 = true) {
  const iso = macchina ? dataIsoRegistro(macchina.scadenzaTaratura) : '';
  if (!fase3 || !iso) return 'Da indicare';
  if (taraturaScaduta(macchina, oggi)) return 'Scaduta';
  return inScadenza(iso, oggi) ? 'In scadenza' : 'Valida';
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
      const tipo = testo(m.tipoMacchina || m.tipo).toLowerCase();
      const stato = tipo === 'trattore' && !haDatiTaratura(m)
        ? STATO_TARATURA_NON_RICHIESTA
        : statoTaratura(m, ctx.oggi, ctx.fase3);
      stati.push(stato);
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
  f.inScadenza = stati.filter((s) => s === 'In scadenza').length;
  return f;
}

/**
 * «Valido», «In scadenza», «Scaduto» o «Da indicare» rispetto a oggi.
 * @param {{ numeroPatentino?: unknown, scadenzaPatentino?: unknown }} operaio
 * @param {Date} oggi
 * @param {boolean} [fase3]
 */
export function statoPatentino(operaio, oggi, fase3 = true) {
  if (!fase3 || !operaio) return 'Da indicare';
  const numeroP = normalizzaNumeroPatentino(operaio.numeroPatentino);
  const scadenza = normalizzaScadenzaPatentino(operaio.scadenzaPatentino);
  if (!numeroP || !scadenza) return 'Da indicare';
  if (patentinoScaduto(scadenza, oggi)) return 'Scaduto';
  return inScadenza(scadenza, oggi) ? 'In scadenza' : 'Valido';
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
  f.inScadenza = stati.filter((s) => s === 'In scadenza').length;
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
    ['Sementi conciate (interventi)', conteggi.trattamentiSementi],
    ['Prodotti di difesa senza numero di registrazione', conteggi.senzaNumeroRegistrazione],
    ['Lavorazioni di campo', conteggi.eventi],
    ['Concimazioni', conteggi.concimazioni],
    ['Fertilizzanti senza tipo (organico o minerale da indicare)', conteggi.senzaTipo]
  );
  if (conteggi.senzaTipo > 0) voci.push([VOCE_DA_SISTEMARE, TESTO_SISTEMA_TIPO_CONCIME]);
  voci.push(
    ['kg di azoto organico per ettaro, massimo per terreno', conteggi.maxKgNHa],
    ['Terreni oltre 170 kg di azoto organico per ettaro', conteggi.terreniOltreZvn],
    ['Irrigazioni', conteggi.irrigazioni],
    [VOCE_IRRIGAZIONI_SENZA_VOLUME, conteggi.irrigazioniSenzaVolume],
    ['Macchine con taratura scaduta', conteggi.tarature],
    ['Tarature in scadenza entro ' + GIORNI_PREAVVISO_SCADENZA + ' giorni', conteggi.taratureInScadenza],
    ['Patentini scaduti', conteggi.patentini],
    ['Patentini in scadenza entro ' + GIORNI_PREAVVISO_SCADENZA + ' giorni', conteggi.patentiniInScadenza]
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
  // «Da indicare» in coda al minerale, con il tipo scritto: senza tipo non c'è un foglio più adatto.
  // Restano fuori dai totali per ettaro del minerale.
  const soloMinerali = voci.filter((v) => v.tipo === 'minerale');
  const minerali = soloMinerali
    .concat(voci.filter((v) => v.tipo !== 'organico' && v.tipo !== 'minerale'))
    .map((v) => {
      v.oggetto.tipo = v.tipo === 'minerale' ? 'Minerale' : TIPO_CONCIME_DA_INDICARE;
      return v;
    });
  const macchineUsate = new Set(registro.flatMap((r) => [testo(r.macchinaId), testo(r.attrezzoId)]).filter(Boolean));

  const eventi = foglioEventi(interventi, ctx);
  const trattamenti = foglioTrattamenti('trattamentiColture', diviso.colture, ctx);
  const prodottiAgricoli = foglioTrattamenti('trattamentiProdotti', diviso.prodottiAgricoli, ctx);
  const sementi = foglioTrattamenti('trattamentiSementi', diviso.sementi, ctx);
  const organica = foglioFertilizzazione('fertilizzazioneOrganica', COLONNE_ORGANICA, organiche, true);
  const minerale = foglioFertilizzazione('fertilizzazioneMinerale', COLONNE_MINERALE, minerali, false, soloMinerali);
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
    senzaNumeroRegistrazione: new Set([...trattamenti.senzaNumero, ...prodottiAgricoli.senzaNumero, ...sementi.senzaNumero]).size,
    concimazioni: voci.length,
    senzaTipo: voci.filter((v) => v.tipo == null).length,
    maxKgNHa: valoriTotali.length ? Math.max(...valoriTotali) : null,
    terreniOltreZvn: valoriTotali.filter((n) => n > LIMITE_AZOTO_ZVN).length,
    irrigazioni: irrigazioni.righe.length,
    irrigazioniSenzaVolume: irrigazioni.senzaVolume,
    tarature: macchine.scadute,
    taratureInScadenza: macchine.inScadenza,
    patentini: operatori.scaduti,
    patentiniInScadenza: operatori.inScadenza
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

/**
 * Pieni aziendali nei costi Economici, senza doppio conteggio con il costo orario.
 * Funzioni pure: nessun accesso a Firestore.
 * @module modules/report/services/report-economici-carburante
 */

import { tariffaMacchinaAllaData } from '../../../core/services/tariffa-macchina.js';
import { eLavoroContoTerzi } from '../../../shared/js/lavoro-conto-terzi.js';
import {
  ORIGINE_PIENO,
  normalizeOrigineCarburante
} from '../../magazzino/lib/carburante-movimento.js';
import {
  dataIsoFromAny,
  euro,
  prodottoCostFromMovimentoUscita
} from './report-economici-aggregate.js';

export const NOTA_CARBURANTE_NON_SOMMATO =
  'Carburante non sommato: controlla nella scheda del mezzo se il costo orario lo comprende già';

function statoMovimentoAnnullato(mov) {
  const s = String((mov && (mov.stato || mov.statoMovimento)) || '').toLowerCase();
  return s === 'annullato' || s === 'stornato' || mov && (mov.annullato === true || mov.stornato === true);
}

/**
 * @param {object|null|undefined} macchina
 * @param {string|null|undefined} dataIso
 * @returns {boolean|null} true/false se indicato, null se manca
 */
export function costoOraComprendeCarburanteAllaData(macchina, dataIso) {
  if (!macchina) return null;
  const storico = Array.isArray(macchina.storicoCostoOra) ? macchina.storicoCostoOra : null;
  if (storico && storico.length) {
    const giorno = dataIso || '9999-12-31';
    let best = null;
    for (const entry of storico) {
      if (!entry || typeof entry !== 'object') continue;
      const dal = entry.validoDal == null || entry.validoDal === '' ? null : String(entry.validoDal).slice(0, 10);
      if (dal != null && dal > giorno) continue;
      if (!best) {
        best = entry;
        continue;
      }
      const bestDal = best.validoDal == null || best.validoDal === '' ? null : String(best.validoDal).slice(0, 10);
      if (bestDal == null && dal != null) best = entry;
      else if (bestDal != null && dal != null && dal >= bestDal) best = entry;
      else if (bestDal == null && dal == null) best = entry;
    }
    if (best && (best.costoOraComprendeCarburante === true || best.costoOraComprendeCarburante === false)) {
      return best.costoOraComprendeCarburante;
    }
  }
  if (macchina.costoOraComprendeCarburante === true || macchina.costoOraComprendeCarburante === false) {
    return macchina.costoOraComprendeCarburante;
  }
  return null;
}

function mezzoHaCostoOrarioNelPeriodo(macchina, dataIso, oreMacchinaNelPeriodo) {
  const tariffa = tariffaMacchinaAllaData(macchina, dataIso);
  if (tariffa != null && tariffa > 0) return true;
  return !!(oreMacchinaNelPeriodo && macchina && macchina.id && oreMacchinaNelPeriodo.has(String(macchina.id)));
}

/**
 * Decide se il pieno entra nel totale Economici.
 * @returns {{ somma: boolean, informativo: boolean, nota: string }}
 */
export function decisioneSommaPienoEconomici({
  macchina,
  dataIso,
  oreMacchinaNelPeriodo
} = {}) {
  const indicato = costoOraComprendeCarburanteAllaData(macchina, dataIso);
  if (indicato === true) {
    return { somma: false, informativo: true, nota: '' };
  }
  if (indicato === false) {
    return { somma: true, informativo: false, nota: '' };
  }
  if (!mezzoHaCostoOrarioNelPeriodo(macchina, dataIso, oreMacchinaNelPeriodo)) {
    return { somma: true, informativo: false, nota: '' };
  }
  return { somma: false, informativo: true, nota: NOTA_CARBURANTE_NON_SOMMATO };
}

/**
 * Pieni aziendali da includere (o mostrare) in Economici.
 * Esclude carico cisterna, pieni conto terzi, annullati/stornati e duplicati.
 *
 * @param {object} input
 * @returns {{ costi: object[], notes: string[], dettaglioInformativo: object[] }}
 */
export function costiPieniAziendaliPerEconomici(input = {}) {
  const movimenti = input.movimenti || [];
  const prodottiById = input.prodottiById instanceof Map ? input.prodottiById : new Map();
  const macchineById = input.macchineById instanceof Map ? input.macchineById : new Map();
  const lavoriById = input.lavoriById instanceof Map ? input.lavoriById : new Map();
  const attivitaById = input.attivitaById instanceof Map ? input.attivitaById : new Map();
  const terreniById = input.terreniById instanceof Map ? input.terreniById : new Map();
  const terreniTuttiById = input.terreniTuttiById instanceof Map ? input.terreniTuttiById : terreniById;
  const oreMacchinaNelPeriodo = input.oreMacchinaNelPeriodo instanceof Set
    ? input.oreMacchinaNelPeriodo
    : new Set(input.oreMacchinaNelPeriodo || []);
  const visti = new Set();
  const costi = [];
  const dettaglioInformativo = [];
  const notes = [];
  let notaNonSommato = false;

  for (const mov of movimenti) {
    if (!mov || mov.tipo !== 'uscita') continue;
    if (normalizeOrigineCarburante(mov.origineCarburante) !== ORIGINE_PIENO) continue;
    if (statoMovimentoAnnullato(mov)) continue;
    const id = mov.id != null ? String(mov.id) : '';
    if (id) {
      if (visti.has(id)) continue;
      visti.add(id);
    }
    const litri = Number(mov.quantita) || 0;
    if (litri <= 0) continue;

    const lavoro = mov.lavoroId ? lavoriById.get(String(mov.lavoroId)) : null;
    const attivita = mov.attivitaId ? attivitaById.get(String(mov.attivitaId)) : null;
    if (eLavoroContoTerzi(lavoro || attivita || mov, terreniTuttiById)) continue;

    const dataIso = dataIsoFromAny(mov.data);
    const macchina = mov.macchinaId ? macchineById.get(String(mov.macchinaId)) : null;
    const macchinaDec = macchina ? Object.assign({ id: mov.macchinaId }, macchina) : { id: mov.macchinaId };
    let decisione = decisioneSommaPienoEconomici({
      macchina: macchinaDec,
      dataIso,
      oreMacchinaNelPeriodo
    });
    const dataLavoroIso = lavoro ? dataIsoFromAny(lavoro.dataInizio || lavoro.data) : (attivita ? dataIsoFromAny(attivita.data) : null);
    if (dataLavoroIso && dataLavoroIso !== dataIso) {
      const decisioneLav = decisioneSommaPienoEconomici({
        macchina: macchinaDec,
        dataIso: dataLavoroIso,
        oreMacchinaNelPeriodo
      });
      if (!decisioneLav.somma) decisione = decisioneLav;
    }

    const prodAnag = prodottiById.get(String(mov.prodottoId || ''));
    const priced = prodottoCostFromMovimentoUscita(mov, prodAnag);
    const nomeProd = (prodAnag && (prodAnag.nome || prodAnag.nomeCommerciale))
      || mov.prodottoNome
      || 'Carburante';

    let terrenoId = null;
    if (lavoro && lavoro.terrenoId && terreniById.has(String(lavoro.terrenoId))) {
      terrenoId = String(lavoro.terrenoId);
    } else if (attivita && attivita.terrenoId && terreniById.has(String(attivita.terrenoId))) {
      terrenoId = String(attivita.terrenoId);
    } else if (mov.terrenoId && terreniById.has(String(mov.terrenoId))) {
      terrenoId = String(mov.terrenoId);
    }

    const entry = {
      id: id || ('pieno-' + costi.length),
      dataIso,
      origine: 'pieno_carburante',
      voci: [{
        origine: 'pieno_carburante',
        categoria: 'carburante',
        descrizione: decisione.somma
          ? `Pieno: ${nomeProd} × ${litri}`
          : `Pieno (solo dettaglio): ${nomeProd} × ${litri}`,
        importo: priced.missingCarburante ? null : priced.costoCarburante,
        prezzoMancante: !!priced.missingCarburante,
        informativo: !decisione.somma
      }],
      costoProdotti: 0,
      costoCarburante: decisione.somma
        ? (priced.missingCarburante ? null : priced.costoCarburante)
        : 0,
      missingProdotti: false,
      missingCarburante: decisione.somma ? !!priced.missingCarburante : false,
      notes: priced.notes || [],
      informativo: !decisione.somma,
      litri: euro(litri) || 0
    };

    const conTerreno = terrenoId ? { ...entry, terrenoId } : { ...entry, nonAttribuito: true };
    if (!decisione.somma) {
      dettaglioInformativo.push(conTerreno);
      if (decisione.nota) notaNonSommato = true;
      const euroTxt = priced.missingCarburante || priced.costoCarburante == null
        ? 'prezzo mancante'
        : String(priced.costoCarburante).replace('.', ',') + ' €';
      notes.push(`Pieno ${nomeProd}: ${euroTxt} (solo dettaglio, non sommato)`);
      continue;
    }

    costi.push(conTerreno);
  }

  if (notaNonSommato) notes.push(NOTA_CARBURANTE_NON_SOMMATO);
  return { costi, notes, dettaglioInformativo };
}

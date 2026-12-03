/**
 * Costi campagna seminativo da lavori completati e diario, come il dettaglio spese del vigneto.
 * @module modules/seminativo/services/seminativo-spese-service
 */

import { getAllAttivita } from '../../../core/services/attivita-service.js';
import { getAllLavori } from '../../../core/services/lavori-service.js';
import { dataIsoLavorazione } from '../models/SeminativoLavorazione.js';
import { dettaglioSpeseCampagna, intervalloCampagna } from '../models/SeminativoSpese.js';
import { getAllTrattamentiSeminativo } from './trattamenti-service.js';
import { costoOreMacchinaConVoce } from '../../report/services/report-macchine-shared.js';

export { dettaglioSpeseCampagna, intervalloCampagna };

function dataUtile(value) {
  return dataIsoLavorazione(value);
}

async function costoMacchineDiario(attivita) {
  let hasParco = false;
  try {
    const { hasModuleAccess } = await import('../../../core/services/tenant-service.js');
    hasParco = await hasModuleAccess('parcoMacchine');
  } catch (err) {
    hasParco = false;
  }
  if (!hasParco) {
    return attivita.map((att) => ({ ...att, costoMacchine: 0, vociMacchineIncomplete: [] }));
  }

  const { getMacchina } = await import('../../parco-macchine/services/macchine-service.js');
  const cache = {};
  async function getMacchinaCached(id) {
    if (!id) return null;
    if (!Object.prototype.hasOwnProperty.call(cache, id)) {
      try {
        cache[id] = await getMacchina(id);
      } catch (err) {
        cache[id] = null;
      }
    }
    return cache[id];
  }

  const out = [];
  for (const att of attivita) {
    const ore = Number(att.oreMacchina) || 0;
    const dataAtt = att.data != null ? att.data : null;
    let costoMacchine = 0;
    /** @type {Array<object>} */
    const vociMacchineIncomplete = [];
    if (ore > 0) {
      if (att.macchinaId) {
        const macchina = await getMacchinaCached(att.macchinaId);
        const { costo, voce } = costoOreMacchinaConVoce(macchina, att.macchinaId, ore, dataAtt);
        if (costo > 0) costoMacchine += costo;
        if (voce) vociMacchineIncomplete.push(voce);
      }
      if (att.attrezzoId && att.attrezzoId !== att.macchinaId) {
        const attrezzo = await getMacchinaCached(att.attrezzoId);
        const { costo, voce } = costoOreMacchinaConVoce(attrezzo, att.attrezzoId, ore, dataAtt);
        if (costo > 0) costoMacchine += costo;
        if (voce) vociMacchineIncomplete.push(voce);
      }
    }
    out.push({ ...att, costoMacchine, vociMacchineIncomplete });
  }
  return out;
}

async function conCostiLavori(lavori, periodo = null) {
  const { calcolaCostiLavoro } = await import('../../vigneto/services/lavori-vigneto-service.js');
  const opts = periodo
    ? { dataDa: periodo.inizio, dataA: periodo.fine }
    : {};
  const out = [];
  for (const lavoro of lavori) {
    const costi = await calcolaCostiLavoro(lavoro.id, lavoro, opts);
    const rilevante = (Number(costi.oreValidate) || 0) > 0
      || (Number(costi.costoManodopera) || 0) > 0
      || (Number(costi.costoMacchine) || 0) > 0
      || (Array.isArray(costi.vociMacchineIncomplete) && costi.vociMacchineIncomplete.length > 0);
    if (periodo && !rilevante) continue;
    out.push({
      ...lavoro,
      costoManodopera: costi.costoManodopera || 0,
      costoMacchine: costi.costoMacchine || 0,
      dateOreValidate: Array.isArray(costi.dateOreValidate) ? costi.dateOreValidate : [],
      inclusoPerOreValidate: !!periodo,
      vociMacchineIncomplete: Array.isArray(costi.vociMacchineIncomplete)
        ? costi.vociMacchineIncomplete
        : []
    });
  }
  return out;
}

async function conCostiDiario(attivita) {
  const { getTariffaProprietario } = await import('../../../core/services/calcolo-compensi-service.js');
  const { getCurrentTenantId } = await import('../../../core/services/tenant-service.js');
  let tariffa = 0;
  try {
    const tenantId = getCurrentTenantId();
    tariffa = tenantId ? await getTariffaProprietario(tenantId) : 0;
  } catch (err) {
    tariffa = 0;
  }
  const conMacchine = await costoMacchineDiario(attivita);
  return conMacchine.map((att) => ({
    ...att,
    costoManodopera: (Number(att.oreNette) || 0) * tariffa
  }));
}

/**
 * @param {Array<{ id: string, terrenoId: string, campagna: string }>} campagne
 * @returns {Promise<Record<string, Object>>}
 */
export async function spesePerCampagne(campagne) {
  const vuoto = {};
  (campagne || []).forEach((campagna) => {
    vuoto[campagna.id] = dettaglioSpeseCampagna({
      terrenoId: campagna.terrenoId,
      campagna: campagna.campagna,
      campagnaId: campagna.id
    });
  });

  let lavori = [];
  let attivita = [];
  let prodotti = [];
  try {
    [lavori, attivita, prodotti] = await Promise.all([
      getAllLavori().catch(() => []),
      getAllAttivita().catch(() => []),
      getAllTrattamentiSeminativo().catch(() => [])
    ]);
  } catch (err) {
    console.warn('[seminativo] spese campagne:', err && err.message);
    return vuoto;
  }

  const ranges = (campagne || []).map((campagna) => ({
    terrenoId: String(campagna.terrenoId || ''),
    intervallo: intervalloCampagna(campagna.campagna)
  })).filter((row) => row.terrenoId && row.intervallo);

  const nelPeriodo = (terrenoId, data) => ranges.some((row) => (
    row.terrenoId === String(terrenoId || '')
    && data
    && data >= row.intervallo.inizio
    && data <= row.intervallo.fine
  ));

  const lavoriAziendali = (lavori || []).filter((lavoro) => (
    lavoro
    && !(lavoro.clienteId && String(lavoro.clienteId).trim())
    && String(lavoro.stato || '').toLowerCase() !== 'annullato'
  ));
  const attivitaUtili = (attivita || []).filter((att) => (
    att
    && !att.lavoroId
    && !att.clienteId
    && nelPeriodo(att.terrenoId, dataUtile(att.data))
  ));

  let attivitaCosto = attivitaUtili.map((att) => ({ ...att, costoManodopera: 0, costoMacchine: 0 }));
  try {
    attivitaCosto = await conCostiDiario(attivitaUtili);
  } catch (err) {
    console.warn('[seminativo] calcolo costi diario:', err && err.message);
  }

  /** Cache costi per terreno|inizio|fine (stesso perimetro ore della campagna) */
  const costiPerChiave = new Map();

  const byId = {};
  for (const campagna of campagne || []) {
    const intervallo = intervalloCampagna(campagna.campagna);
    const terrenoId = String(campagna.terrenoId || '');
    let lavoriCampagna = [];
    if (intervallo && terrenoId) {
      const key = `${terrenoId}|${intervallo.inizio}|${intervallo.fine}`;
      if (!costiPerChiave.has(key)) {
        const lavoriTerreno = lavoriAziendali.filter((l) => String(l.terrenoId || '') === terrenoId);
        try {
          costiPerChiave.set(key, await conCostiLavori(lavoriTerreno, intervallo));
        } catch (err) {
          console.warn('[seminativo] calcolo costi lavori:', err && err.message);
          costiPerChiave.set(key, []);
        }
      }
      lavoriCampagna = costiPerChiave.get(key) || [];
    }
    byId[campagna.id] = dettaglioSpeseCampagna({
      terrenoId: campagna.terrenoId,
      campagna: campagna.campagna,
      campagnaId: campagna.id,
      intervallo,
      lavori: lavoriCampagna,
      attivita: attivitaCosto,
      prodotti
    });
  }
  return byId;
}

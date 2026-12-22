/**
 * Campo «Acqua distribuita (m³)» sui form lavoro e attività: visibile solo per i tipi di irrigazione.
 * Facoltativo; salva `volumeM3` e `unitaVolume: 'm3'` come le irrigazioni delle orticole.
 * @module shared/js/irrigazione-volume-form
 */

import {
  IRRIGAZIONE_UNITA_VOLUME,
  isTipoIrrigazione,
  volumeM3DaRecord,
  volumeM3Valido
} from '../../modules/orticole/models/OrticolaIrrigazione.js';

export const MESSAGGIO_VOLUME_NON_VALIDO = 'L\'acqua distribuita deve essere un numero maggiore di zero (metri cubi).';

/** Nome del tipo scelto: testo dell'opzione o, se manca, il valore. */
export function nomeTipoDaSelect(select) {
  if (!select) return '';
  const opt = select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null;
  const testo = opt && opt.value ? String(opt.textContent || '').trim() : '';
  return testo || String(select.value || '').trim();
}

function tipoSceltoEIrrigazione(tipoSelectIds) {
  return tipoSelectIds.some((id) => {
    const select = document.getElementById(id);
    return select && (isTipoIrrigazione(nomeTipoDaSelect(select)) || isTipoIrrigazione(select.value));
  });
}

/**
 * Mostra o nasconde il gruppo del campo in base al tipo scelto.
 * @param {{ tipoSelectIds: string[], gruppoId: string }} opts
 * @returns {boolean} visibile
 */
export function aggiornaCampoVolumeIrrigazione({ tipoSelectIds, gruppoId }) {
  const gruppo = document.getElementById(gruppoId);
  const visibile = tipoSceltoEIrrigazione(tipoSelectIds || []);
  if (gruppo) gruppo.style.display = visibile ? '' : 'none';
  return visibile;
}

/**
 * Aggancia l'aggiornamento al cambio di categoria / tipo. Una sola volta per form.
 * @param {{ formId: string, tipoSelectIds: string[], gruppoId: string, idsCambio?: string[] }} opts
 */
export function installaCampoVolumeIrrigazione(opts) {
  const form = document.getElementById(opts.formId);
  if (!form) return;
  aggiornaCampoVolumeIrrigazione(opts);
  if (form.dataset.volumeIrrigazione === '1') return;
  form.dataset.volumeIrrigazione = '1';
  const ids = new Set([].concat(opts.tipoSelectIds || [], opts.idsCambio || []));
  form.addEventListener('change', (e) => {
    if (e.target && ids.has(e.target.id)) aggiornaCampoVolumeIrrigazione(opts);
  });
}

/** Scrive nel campo il volume salvato (anche dal vecchio `volume`), o lo svuota. */
export function scriviVolumeIrrigazioneNelForm(inputId, record) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const v = volumeM3DaRecord(record);
  input.value = v != null ? String(v) : '';
}

/**
 * Campi da unire al salvataggio. Tipo non irrigazione: nessun campo (i dati già salvati restano).
 * Campo vuoto in modifica su un record che aveva il volume: `eliminaCampo()` per toglierlo.
 * @param {{ tipoLavoro: string, valore: unknown, originale?: object|null, eliminaCampo?: Function }} opts
 * @returns {{ campi: object, errore: string|null }}
 */
export function campiVolumeIrrigazione({ tipoLavoro, valore, originale, eliminaCampo }) {
  if (!isTipoIrrigazione(tipoLavoro)) return { campi: {}, errore: null };
  const grezzo = valore == null ? '' : String(valore).trim();
  if (!grezzo) {
    const aveva = originale && (originale.volumeM3 != null || originale.volume != null);
    if (aveva && typeof eliminaCampo === 'function') {
      const campi = { volumeM3: eliminaCampo(), unitaVolume: eliminaCampo() };
      if (originale.volume != null) campi.volume = eliminaCampo();
      return { campi, errore: null };
    }
    return { campi: {}, errore: null };
  }
  const v = volumeM3Valido(grezzo);
  if (v == null) return { campi: {}, errore: MESSAGGIO_VOLUME_NON_VALIDO };
  return { campi: { volumeM3: v, unitaVolume: IRRIGAZIONE_UNITA_VOLUME }, errore: null };
}

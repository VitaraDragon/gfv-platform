/**
 * Stima guidata del costo orario macchina (valore, anni, ore/anno ± gasolio/manutenzione).
 * Funzione pura, indipendente da Firebase/DOM.
 *
 * Formula: (prezzo / anni + manutenzione) / oreAnno + litriOra × prezzoLitro
 * Arrotondamento a 0,50 €.
 *
 * @module core/services/stima-costo-orario
 */

/**
 * @param {unknown} n
 * @returns {number|null}
 */
function numOrNull(n) {
  if (n == null || n === '') return null;
  const v = Number(n);
  return Number.isFinite(v) ? v : null;
}

/**
 * Arrotonda a multipli di 0,50 € (verso il più vicino; .25/.75 verso l'alto).
 * @param {number} value
 * @returns {number}
 */
export function arrotondaMezzoEuro(value) {
  return Math.round(Number(value) * 2) / 2;
}

/**
 * Calcola una stima di costo orario.
 *
 * @param {{
 *   prezzo?: number|string|null,
 *   anniUso?: number|string|null,
 *   oreAnno?: number|string|null,
 *   manutenzioneAnno?: number|string|null,
 *   litriOra?: number|string|null,
 *   prezzoLitro?: number|string|null
 * }} input
 * @returns {{ ok: true, stima: number } | { ok: false, errore: string }}
 */
export function stimaCostoOrario(input = {}) {
  const prezzo = numOrNull(input.prezzo);
  const anniUso = numOrNull(input.anniUso);
  const oreAnno = numOrNull(input.oreAnno);
  const manutenzioneAnno = numOrNull(input.manutenzioneAnno) ?? 0;
  const litriOra = numOrNull(input.litriOra);
  const prezzoLitro = numOrNull(input.prezzoLitro);

  if (prezzo == null || prezzo <= 0) {
    return { ok: false, errore: 'Indica il prezzo pagato (o il valore di oggi) maggiore di zero.' };
  }
  if (anniUso == null || anniUso <= 0) {
    return { ok: false, errore: 'Indica per quanti anni pensi di usare la macchina (maggiore di zero).' };
  }
  if (oreAnno == null || oreAnno <= 0) {
    return { ok: false, errore: 'Indica quante ore di lavoro fai all\'anno (maggiore di zero).' };
  }
  if (manutenzioneAnno < 0) {
    return { ok: false, errore: 'La manutenzione all\'anno non può essere negativa.' };
  }

  const gasolioCompilato = litriOra != null || prezzoLitro != null;
  if (gasolioCompilato) {
    if (litriOra == null || litriOra < 0 || prezzoLitro == null || prezzoLitro < 0) {
      return {
        ok: false,
        errore: 'Per il gasolio indica sia i litri all\'ora sia il prezzo al litro (zero o più).'
      };
    }
  }

  const costoFissoOra = (prezzo / anniUso + manutenzioneAnno) / oreAnno;
  const costoGasolioOra = gasolioCompilato ? litriOra * prezzoLitro : 0;
  const stima = arrotondaMezzoEuro(costoFissoOra + costoGasolioOra);

  if (!Number.isFinite(stima) || stima < 0) {
    return { ok: false, errore: 'Non riesco a calcolare una stima con questi numeri.' };
  }

  return { ok: true, stima };
}

/**
 * Criteri puri di ripresa: quota ettari e chiusura parziale.
 * Nessun Firebase: lista e form possono importarli senza il CDN.
 *
 * @module core/services/lavoro-ripresa-criteri
 */

function numeroHa(valore) {
  const n = Number(valore);
  return Number.isFinite(n) ? n : null;
}

/**
 * Quota ettari della ripresa: superficieRipresaHa, altrimenti rimanenza ancora positiva,
 * altrimenti quantità salvata / dose. Mai la superficie piena del terreno.
 * @param {object} lavoro
 * @returns {number|null}
 */
export function quotaEttariRipresa(lavoro) {
  if (!lavoro || !lavoro.ripresaDaLavoroId) return null;
  const prevista = numeroHa(lavoro.superficieRipresaHa);
  if (prevista != null && prevista > 0) return prevista;
  const rimanente = numeroHa(lavoro.superficieRimanente);
  if (rimanente != null && rimanente > 0) return rimanente;
  const prodotti = lavoro.miscelaPrevista && Array.isArray(lavoro.miscelaPrevista.prodotti)
    ? lavoro.miscelaPrevista.prodotti
    : [];
  for (const riga of prodotti) {
    const quantita = numeroHa(riga && riga.quantita);
    const dose = numeroHa(riga && (riga.dosePerEttaro != null ? riga.dosePerEttaro : riga.dosaggio));
    if (quantita != null && quantita > 0 && dose != null && dose > 0) {
      return quantita / dose;
    }
  }
  return null;
}

/**
 * True se la ripresa è ancora parziale. Il chiamante e lo stato `completato`
 * vincono su un `completamentoParziale: true` rimasto sul documento.
 * @param {{ isParziale?: boolean }} [options]
 * @param {{ stato?: string, percentualeCompletamento?: number, completamentoParziale?: boolean }} [lavoro]
 * @returns {boolean}
 */
export function chiusuraRipresaParziale(options, lavoro) {
  if (options && options.isParziale === true) return true;
  if (options && options.isParziale === false) return false;
  const stato = String((lavoro && lavoro.stato) || '');
  const perc = Number(lavoro && lavoro.percentualeCompletamento);
  if (stato === 'completato' || stato === 'completato_da_approvare') {
    if (!Number.isFinite(perc) || perc >= 100) return false;
  }
  if (Number.isFinite(perc) && perc >= 100) return false;
  return Boolean(lavoro && lavoro.completamentoParziale === true);
}

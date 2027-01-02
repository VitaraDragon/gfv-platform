/**
 * Dettaglio prezzi in Abbonamento: piano Base più i moduli, uguale al totale.
 * @module core/js/abbonamento-dettaglio-prezzi
 */

export function dettaglioPrezziAbbonamento(opts) {
  const o = opts || {};
  const planId = String(o.planId || '');
  const planPrice = Number(o.planPrice) || 0;
  const moduli = Array.isArray(o.moduliSingoli) ? o.moduliSingoli : [];
  const totale = o.totale != null ? Number(o.totale) : planPrice + moduli.reduce((s, m) => s + (Number(m.prezzo) || 0), 0);
  const pezzi = [];
  if (planId === 'base' || planPrice > 0) {
    pezzi.push('Piano Base €' + planPrice + '/mese');
  }
  moduli.forEach((m) => {
    const nome = (m && (m.nome || m.name || m.id)) || 'Modulo';
    const prezzo = Number(m && (m.prezzo != null ? m.prezzo : m.price)) || 0;
    pezzi.push(nome + ' €' + prezzo + '/mese');
  });
  const testo = pezzi.join(' + ') + (pezzi.length ? ' = €' + totale + '/mese' : '€' + totale + '/mese');
  return { testo, pezzi, totale };
}

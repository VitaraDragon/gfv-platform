/**
 * Plurale italiano e conteggio (solo visualizzazione).
 * Allineato a shared/js/plurale-it.js.
 */

function plurale(n, singolare, pluraleForm) {
  const num = Number(n) || 0;
  return num === 1 ? singolare : pluraleForm;
}

function fraseConteggio(n, singolare, pluraleForm) {
  const num = Number(n) || 0;
  return `${num} ${plurale(num, singolare, pluraleForm)}`;
}

module.exports = {
  plurale,
  fraseConteggio,
};

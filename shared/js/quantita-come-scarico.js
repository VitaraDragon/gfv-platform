/**
 * Quantità prodotto con la stessa regola dello scarico a chiusura lavoro.
 * Non scrive movimenti né documenti: corregge solo la lettura.
 * @module shared/js/quantita-come-scarico
 */

function testo(value) {
  return String(value == null ? '' : value).trim();
}

function numeroFinito(value) {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function arrotonda(value, decimals = 2) {
  const n = numeroFinito(value);
  if (n == null) return null;
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

/** Stessa regola di superficieRealeLavoro, senza import circolare. */
function superficieRealeLavoro(lavoro, terreno) {
  const lavorata = numeroFinito(lavoro && lavoro.superficieTotaleLavorata);
  const anagrafe = numeroFinito(terreno && terreno.superficie);
  if (lavorata != null && lavorata > 0) {
    if (anagrafe != null && anagrafe > 0) {
      const scarto = Math.abs(lavorata - anagrafe) / anagrafe;
      if (scarto <= 0.01) return arrotonda(anagrafe, 2);
    }
    return arrotonda(lavorata, 2);
  }
  return anagrafe != null && anagrafe > 0 ? arrotonda(anagrafe, 2) : null;
}

function quasiUguale(a, b) {
  if (a == null || b == null) return false;
  return Math.abs(Number(a) - Number(b)) < 0.0006;
}

/**
 * Superficie da usare per dose × ettari, allineata allo scarico.
 * Lavori parziali e riprese: solo la superficie di quell'intervento.
 * @param {object|null|undefined} lavoro
 * @param {object|null|undefined} terreno
 * @returns {number|null}
 */
export function superficieComeScarico(lavoro, terreno) {
  if (lavoro && lavoro.ripresaDaLavoroId) {
    const prevista = numeroFinito(lavoro.superficieRipresaHa);
    if (prevista != null && prevista > 0) return arrotonda(prevista, 2);
    const rimanente = numeroFinito(lavoro.superficieRimanente);
    if (rimanente != null && rimanente > 0) return arrotonda(rimanente, 2);
    const lavorata = numeroFinito(lavoro.superficieTotaleLavorata);
    if (lavorata != null && lavorata > 0) return arrotonda(lavorata, 2);
    return null;
  }
  if (lavoro && lavoro.completatoTramiteRipresaId) {
    const prima = numeroFinito(lavoro.superficieEseguitaPrimaRipresa);
    if (prima != null && prima > 0) return arrotonda(prima, 2);
  }
  if (lavoro && lavoro.completamentoParziale) {
    const lavorata = numeroFinito(lavoro.superficieTotaleLavorata || lavoro.superficieLavorata);
    if (lavorata != null && lavorata > 0) return arrotonda(lavorata, 2);
  }
  return superficieRealeLavoro(lavoro, terreno);
}

/**
 * True se l'unità è una dose per ettaro (kg/ha, L/ha, …).
 * @param {unknown} unita
 * @returns {boolean}
 */
export function eUnitaPerEttaro(unita) {
  return /\/\s*ha\b/i.test(testo(unita));
}

function dosePerEttaroDi(prodotto) {
  if (!prodotto) return null;
  return numeroFinito(
    prodotto.dosePerEttaro != null
      ? prodotto.dosePerEttaro
      : (prodotto.dosaggio != null ? prodotto.dosaggio : prodotto.doseHa)
  );
}

function unitaDi(prodotto) {
  return testo(prodotto && (prodotto.unita || prodotto.unitaDosaggio || prodotto.unitaMisura));
}

function chiaveProdotto(prodotto) {
  if (!prodotto) return '';
  if (prodotto.prodottoId != null && String(prodotto.prodottoId).trim()) {
    return 'id:' + String(prodotto.prodottoId).trim();
  }
  return 'nome:' + testo(prodotto.prodotto || prodotto.nome).toLowerCase();
}

/**
 * Quantità netta scaricata per un prodotto sul lavoro (uscite meno storni).
 * @param {object[]|null|undefined} movimenti
 * @param {object|null|undefined} prodotto
 * @returns {number|null}
 */
export function quantitaScaricataNetta(movimenti, prodotto) {
  const chiave = chiaveProdotto(prodotto);
  if (!chiave || chiave === 'nome:') return null;
  let netto = 0;
  let visto = false;
  (movimenti || []).forEach((m) => {
    if (!m) return;
    const stessa = (m.prodottoId && prodotto.prodottoId && String(m.prodottoId) === String(prodotto.prodottoId))
      || (!prodotto.prodottoId && testo(m.prodotto || m.nomeProdotto || m.nome).toLowerCase() === testo(prodotto.prodotto || prodotto.nome).toLowerCase());
    if (!stessa) return;
    const q = numeroFinito(m.quantita);
    if (q == null || q === 0) return;
    const tipo = String(m.tipo || '').toLowerCase();
    if (tipo === 'uscita' || tipo === 'scarico') {
      netto += q;
      visto = true;
    } else if (tipo === 'entrata' || tipo === 'storno') {
      netto -= q;
      visto = true;
    }
  });
  if (!visto) return null;
  return arrotonda(Math.max(0, netto), 4);
}

function quantitaSembraCalcolata(quantita, dose, superfici) {
  if (quantita == null || dose == null) return false;
  return (superfici || []).some((ha) => {
    if (ha == null || !(ha > 0)) return false;
    return quasiUguale(quantita, arrotonda(dose * ha, 4))
      || quasiUguale(quantita, arrotonda(dose * ha, 3))
      || quasiUguale(quantita, arrotonda(dose * ha, 2));
  });
}

/**
 * Quantità da mostrare in lettura.
 * 1) scarico collegato, al netto degli storni
 * 2) quantità scritta a mano dall'operatore
 * 3) dose per ettaro × superficie come lo scarico
 *
 * @param {object|null|undefined} prodotto
 * @param {{
 *   lavoro?: object|null,
 *   terreno?: object|null,
 *   movimenti?: object[],
 *   superficieHa?: number|null
 * }} [ctx]
 * @returns {number|null}
 */
export function quantitaLetturaComeScarico(prodotto, ctx = {}) {
  if (!prodotto) return null;
  const scaricata = quantitaScaricataNetta(ctx.movimenti, prodotto);
  if (scaricata != null) return scaricata;

  const salvata = numeroFinito(prodotto.quantita);
  const dose = dosePerEttaroDi(prodotto);
  const unita = unitaDi(prodotto);
  if (unita && !eUnitaPerEttaro(unita)) return salvata;

  const superficieDaRegola = superficieComeScarico(ctx.lavoro, ctx.terreno);
  const superficie = superficieDaRegola != null
    ? superficieDaRegola
    : (ctx.superficieHa != null ? numeroFinito(ctx.superficieHa) : null);

  const polygon = numeroFinito(ctx.lavoro && (ctx.lavoro.superficieTotaleLavorata || ctx.lavoro.superficieLavorata));
  const anagrafe = numeroFinito(ctx.terreno && ctx.terreno.superficie);
  const calcolataNuova = dose != null && superficie != null && superficie > 0
    ? arrotonda(dose * superficie, 4)
    : null;

  if (salvata != null) {
    const automatica = quantitaSembraCalcolata(salvata, dose, [polygon, anagrafe, superficie, ctx.superficieHa]);
    if (!automatica) return salvata;
  }

  if (calcolataNuova != null) return calcolataNuova;
  return salvata;
}

/**
 * Copia le righe prodotto con la quantità di lettura corretta.
 * @param {object[]|null|undefined} prodotti
 * @param {object} [ctx]
 * @returns {object[]}
 */
export function allineaQuantitaProdottiLettura(prodotti, ctx = {}) {
  return (prodotti || []).filter(Boolean).map((p) => {
    const q = quantitaLetturaComeScarico(p, ctx);
    if (q == null || q === numeroFinito(p.quantita)) return p;
    return Object.assign({}, p, { quantita: q });
  });
}

/**
 * Copia la miscela con le quantità di lettura allineate allo scarico.
 * @param {object|null|undefined} miscela
 * @param {object} [ctx]
 * @returns {object|null|undefined}
 */
export function miscelaConQuantitaComeScarico(miscela, ctx = {}) {
  if (!miscela || !Array.isArray(miscela.prodotti)) return miscela;
  return Object.assign({}, miscela, {
    prodotti: allineaQuantitaProdottiLettura(miscela.prodotti, ctx)
  });
}

/**
 * Calcolo del carico botte e concentrazione della miscela.
 * Funzioni pure: niente DOM, niente NaN né Infinity.
 * 1 quintale d'acqua = 100 litri = 1 ettolitro.
 * @module shared/js/carico-botte
 */

import { arrotonda, numeroFinito, unitaBreveDose } from './registro-trattamenti.js';
import { formattaQuantitaIt } from './formato-quantita.js';

const TOLLERANZA_FP = 1e-6;
const RESTO_MINIMO_HL = 0.01;

function numeroPositivo(valore) {
  const n = numeroFinito(valore);
  return n != null && n > 0 ? n : null;
}

function testoIt(valore, decimali = 3) {
  if (valore == null || !Number.isFinite(Number(valore))) return '';
  return formattaQuantitaIt(valore, decimali);
}

function testoConcentrazione(valore, unita) {
  return testoIt(valore, 1) + ' ' + unita;
}

/**
 * Capacità botte in ettolitri: prima il campo nuovo, poi i quintali già in anagrafica.
 * @param {object|null|undefined} fonte
 * @returns {number|null}
 */
export function capacitaBotteHlDaFonte(fonte) {
  if (!fonte || typeof fonte !== 'object') return null;
  return numeroPositivo(fonte.capacitaBotteHl) || numeroPositivo(fonte.capacitaBotteQuintali);
}

/**
 * Concentrazione in g/hl o ml/hl, stesso conto del semaforo etichetta:
 * (dose per ettaro × fattore unità) / acqua hl/ha.
 * @returns {{ valore: number, unita: string, testo: string }|null}
 */
export function concentrazioneMiscela({
  doseHa,
  unita,
  acquaHlHa,
  dosePerEttolitro,
  unitaDosePerEttolitro
} = {}) {
  const acqua = numeroPositivo(acquaHlHa);
  const dose = numeroFinito(doseHa);
  if (acqua != null && dose != null && dose >= 0) {
    const breve = unitaBreveDose(unita);
    if (breve === 'kg' || breve === 'g') {
      const grammi = breve === 'kg' ? dose * 1000 : dose;
      const valore = arrotonda(grammi / acqua, 3);
      if (valore == null || !Number.isFinite(valore)) return null;
      return { valore, unita: 'g/hl', testo: testoConcentrazione(valore, 'g/hl') };
    }
    if (breve === 'L' || breve === 'ml') {
      const ml = breve === 'L' ? dose * 1000 : dose;
      const valore = arrotonda(ml / acqua, 3);
      if (valore == null || !Number.isFinite(valore)) return null;
      return { valore, unita: 'ml/hl', testo: testoConcentrazione(valore, 'ml/hl') };
    }
  }
  const doseHl = numeroFinito(dosePerEttolitro);
  if (doseHl == null) return null;
  const breveHl = unitaBreveDose(unitaDosePerEttolitro);
  if (!breveHl) return null;
  if (breveHl === 'g' || breveHl === 'ml') {
    const unitaTxt = breveHl === 'g' ? 'g/hl' : 'ml/hl';
    return { valore: doseHl, unita: unitaTxt, testo: testoConcentrazione(doseHl, unitaTxt) };
  }
  if (breveHl === 'kg') {
    const valore = arrotonda(doseHl * 1000, 3);
    if (valore == null) return null;
    return { valore, unita: 'g/hl', testo: testoConcentrazione(valore, 'g/hl') };
  }
  if (breveHl === 'L') {
    const valore = arrotonda(doseHl * 1000, 3);
    if (valore == null) return null;
    return { valore, unita: 'ml/hl', testo: testoConcentrazione(valore, 'ml/hl') };
  }
  return null;
}

function quantitaPerAcqua(doseHa, acquaHl, acquaHlHa) {
  const dose = numeroFinito(doseHa);
  const acqua = numeroFinito(acquaHl);
  const perHa = numeroPositivo(acquaHlHa);
  if (dose == null || acqua == null || perHa == null) return null;
  const q = arrotonda(dose * acqua / perHa, 4);
  return q != null && Number.isFinite(q) ? q : null;
}

function prodottiPerBotte(prodotti, acquaHl, acquaHlHa) {
  return (Array.isArray(prodotti) ? prodotti : []).map((p) => {
    const doseHa = p && (p.doseHa != null ? p.doseHa : p.dosePerEttaro);
    const unita = (p && (p.unita || p.unitaDosaggio)) || '';
    return {
      nome: (p && (p.nome || p.prodotto)) || '',
      doseHa: numeroFinito(doseHa),
      unita,
      quantita: quantitaPerAcqua(doseHa, acquaHl, acquaHlHa)
    };
  });
}

/**
 * Carico botte per un campo.
 * Se manca acqua, capacità o superficie non produce NaN/Infinity.
 */
export function calcolaCaricoBotte({
  superficieHa,
  acquaHlHa,
  capacitaBotteHl,
  prodotti
} = {}) {
  const ha = numeroPositivo(superficieHa);
  const acquaHa = numeroPositivo(acquaHlHa);
  const capacita = numeroPositivo(capacitaBotteHl);
  const lista = Array.isArray(prodotti) ? prodotti : [];
  const acquaTotaleHl = ha != null && acquaHa != null ? arrotonda(ha * acquaHa, 4) : null;
  const totaleCampo = lista.map((p) => {
    const doseHa = p && (p.doseHa != null ? p.doseHa : p.dosePerEttaro);
    const unita = (p && (p.unita || p.unitaDosaggio)) || '';
    const quantita = ha != null && numeroFinito(doseHa) != null
      ? arrotonda(numeroFinito(doseHa) * ha, 4)
      : numeroFinito(p && p.quantita);
    return {
      nome: (p && (p.nome || p.prodotto)) || '',
      doseHa: numeroFinito(doseHa),
      unita,
      quantita: quantita != null && Number.isFinite(quantita) ? quantita : null,
      concentrazione: concentrazioneMiscela({
        doseHa,
        unita,
        acquaHlHa: acquaHa,
        dosePerEttolitro: p && p.dosePerEttolitro,
        unitaDosePerEttolitro: p && p.unitaDosePerEttolitro
      })
    };
  });

  const vuoto = {
    ok: false,
    superficieHa: ha,
    acquaHlHa: acquaHa,
    acquaTotaleHl: acquaTotaleHl != null && Number.isFinite(acquaTotaleHl) ? acquaTotaleHl : null,
    capacitaBotteHl: capacita,
    superficiePerBottePienaHa: null,
    bottiPiene: null,
    acquaBotteParzialeHl: null,
    prodottiTotaleCampo: totaleCampo,
    prodottiBottePiena: [],
    prodottiBotteParziale: [],
    mancaCapacita: capacita == null,
    mancaAcqua: acquaHa == null,
    mancaSuperficie: ha == null
  };

  if (ha == null || acquaHa == null || capacita == null || acquaTotaleHl == null || !(acquaTotaleHl > 0)) {
    return vuoto;
  }

  const superficiePerBottePienaHa = arrotonda(capacita / acquaHa, 4);
  let bottiPiene = Math.floor(acquaTotaleHl / capacita + TOLLERANZA_FP);
  if (!Number.isFinite(bottiPiene) || bottiPiene < 0) bottiPiene = 0;
  let resto = arrotonda(acquaTotaleHl - bottiPiene * capacita, 4);
  if (resto == null || !Number.isFinite(resto) || resto < RESTO_MINIMO_HL) resto = 0;
  if (resto === 0 && bottiPiene === 0 && acquaTotaleHl > 0) {
    resto = acquaTotaleHl;
  }

  return {
    ok: true,
    superficieHa: ha,
    acquaHlHa: acquaHa,
    acquaTotaleHl,
    capacitaBotteHl: capacita,
    superficiePerBottePienaHa: superficiePerBottePienaHa != null && Number.isFinite(superficiePerBottePienaHa)
      ? superficiePerBottePienaHa
      : null,
    bottiPiene,
    acquaBotteParzialeHl: resto,
    prodottiTotaleCampo: totaleCampo,
    prodottiBottePiena: prodottiPerBotte(lista, capacita, acquaHa),
    prodottiBotteParziale: resto > 0 ? prodottiPerBotte(lista, resto, acquaHa) : [],
    mancaCapacita: false,
    mancaAcqua: false,
    mancaSuperficie: false
  };
}

/** Frase agricola della ripartizione botti. */
export function testoRipartizioneBotti(carico) {
  if (!carico || !carico.ok) return '';
  const y = testoIt(carico.capacitaBotteHl);
  const n = carico.bottiPiene || 0;
  const z = carico.acquaBotteParzialeHl || 0;
  if (n === 0 && z > 0) {
    return '1 botte parziale da ' + testoIt(z) + ' hl';
  }
  if (n >= 1 && z === 0) {
    return n === 1 ? '1 botte piena da ' + y + ' hl' : n + ' botti piene da ' + y + ' hl';
  }
  if (n >= 1 && z > 0) {
    const piene = n === 1 ? '1 botte piena da ' + y + ' hl' : n + ' botti piene da ' + y + ' hl';
    return piene + ' + 1 botte finale da ' + testoIt(z) + ' hl';
  }
  return '';
}

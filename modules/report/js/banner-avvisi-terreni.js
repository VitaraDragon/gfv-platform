/**
 * Banner avvisi Report Terreni / Report Vigneti: un terreno resta la frase originale,
 * più terreni dello stesso tipo elencano i nomi (max 5 + «e altri N»).
 * @module modules/report/js/banner-avvisi-terreni
 */

const MAX_NOMI = 5;

/**
 * @param {unknown} riga
 * @returns {string}
 */
function nomeRiga(riga) {
  const r = riga || {};
  return String(r.label || r.nome || r.terrenoNome || r.varieta || '').trim() || 'Senza nome';
}

/**
 * @param {string[]} nomi
 * @returns {string}
 */
function elencoNomi(nomi) {
  const lista = (nomi || []).filter(Boolean);
  if (lista.length <= MAX_NOMI) return lista.join(', ');
  return lista.slice(0, MAX_NOMI).join(', ') + ' e altri ' + (lista.length - MAX_NOMI);
}

/**
 * @param {string} avviso
 * @returns {'senza_campagna'|'coltura'|'senza_vendite'|'altro'}
 */
function tipoAvvisoAnagrafica(avviso) {
  const t = String(avviso || '');
  if (/senza campagna in anagrafica/i.test(t)) return 'senza_campagna';
  if (/Coltura non riconosciuta/i.test(t)) return 'coltura';
  return 'altro';
}

/**
 * @param {Array<object>} righe
 * @param {{ unitaPlurale?: string }} [opts]
 * @returns {string}
 */
export function bannerAvvisiTerreni(righe, opts) {
  const unita = (opts && opts.unitaPlurale) || 'terreni';
  const lista = Array.isArray(righe) ? righe.filter(Boolean) : [];
  const gruppi = {
    senza_campagna: [],
    coltura: [],
    senza_vendite: [],
    altro: []
  };

  lista.forEach((riga) => {
    if (riga.avviso) {
      gruppi[tipoAvvisoAnagrafica(riga.avviso)].push(riga);
    }
    if (riga.avvisoSenzaVendite) {
      gruppi.senza_vendite.push(riga);
    }
  });

  const frasi = [];

  if (gruppi.senza_campagna.length === 1) {
    frasi.push(String(gruppi.senza_campagna[0].avviso || ''));
  } else if (gruppi.senza_campagna.length > 1) {
    const n = gruppi.senza_campagna.length;
    frasi.push(
      n + ' ' + unita + ' senza campagna in anagrafica: ' +
      elencoNomi(gruppi.senza_campagna.map(nomeRiga))
    );
  }

  if (gruppi.coltura.length === 1) {
    frasi.push(String(gruppi.coltura[0].avviso || ''));
  } else if (gruppi.coltura.length > 1) {
    const n = gruppi.coltura.length;
    frasi.push(
      n + ' ' + unita + ' con coltura non riconosciuta o senza modulo dedicato: ' +
      elencoNomi(gruppi.coltura.map(nomeRiga))
    );
  }

  if (gruppi.senza_vendite.length === 1) {
    frasi.push(String(gruppi.senza_vendite[0].avvisoSenzaVendite || ''));
  } else if (gruppi.senza_vendite.length > 1) {
    const n = gruppi.senza_vendite.length;
    const unitaVendite = unita === 'vigneti' ? 'vigneti' : unita;
    frasi.push(
      n + ' ' + unitaVendite + ' senza vendite nel periodo: ' +
      elencoNomi(gruppi.senza_vendite.map(nomeRiga))
    );
  }

  if (gruppi.altro.length === 1) {
    frasi.push(String(gruppi.altro[0].avviso || ''));
  } else if (gruppi.altro.length > 1) {
    gruppi.altro.forEach((riga) => {
      if (riga.avviso) frasi.push(String(riga.avviso));
    });
  }

  return frasi.filter(Boolean).join(' ');
}

/**
 * Riepilogo e messaggi per l'import piano colturale.
 * @module core/services/pcg-import/pcg-summary
 */

import {
  AZIONE_ABBINA,
  AZIONE_ABBINA_PIU,
  AZIONE_CONTROLLA,
  AZIONE_IGNORA,
  AZIONE_NUOVO
} from './pcg-constants.js';
import { elencoTerrenoIds } from './pcg-propose.js';

/**
 * True se la riga è un abbinamento (singolo o multiplo).
 * @param {object} p
 */
export function isAzioneAbbina(p) {
  return (
    !!p &&
    (p.azione === AZIONE_ABBINA ||
      p.azione === AZIONE_ABBINA_PIU ||
      p.azione === AZIONE_CONTROLLA)
  );
}

/**
 * Righe spuntate in modalità abbina/controlla senza terreno scelto.
 * @param {Array<object>} proposte
 * @returns {Array<object>}
 */
export function trovaIncompletiSenzaTerreno(proposte) {
  return (proposte || []).filter(
    (p) => p && p.selezionato && isAzioneAbbina(p) && elencoTerrenoIds(p).length === 0
  );
}

/**
 * @param {Array<object>} proposte
 * @returns {{
 *   creati: number,
 *   abbinati: number,
 *   ignorati: number,
 *   aspettanoTerreno: number,
 *   multiSuTerreni: number[]
 * }}
 */
export function contaRiepilogoProposte(proposte) {
  let creati = 0;
  let abbinati = 0;
  let ignorati = 0;
  let aspettanoTerreno = 0;
  /** Quante volte un appezzamento va su N>1 terreni (valori N). */
  const multiSuTerreni = [];

  (proposte || []).forEach((p) => {
    if (!p || !p.selezionato || p.azione === AZIONE_IGNORA) {
      ignorati += 1;
      return;
    }
    if (p.azione === AZIONE_NUOVO) {
      creati += 1;
      return;
    }
    if (isAzioneAbbina(p)) {
      const ids = elencoTerrenoIds(p);
      if (ids.length === 0) {
        aspettanoTerreno += 1;
        return;
      }
      abbinati += 1;
      if (ids.length > 1) multiSuTerreni.push(ids.length);
      return;
    }
    ignorati += 1;
  });

  return { creati, abbinati, ignorati, aspettanoTerreno, multiSuTerreni };
}

/**
 * Es. «6 da abbinare (uno su 2 terreni)».
 * @param {number} abbinati
 * @param {number[]} multiSuTerreni
 * @returns {string}
 */
export function testoConteggioAbbinati(abbinati, multiSuTerreni) {
  const base = `${abbinati} da abbinare`;
  const multi = Array.isArray(multiSuTerreni) ? multiSuTerreni.filter((n) => n > 1) : [];
  if (multi.length === 0) return base;
  if (multi.length === 1) {
    return `${base} (uno su ${multi[0]} terreni)`;
  }
  const parti = multi.map((n) => `uno su ${n} terreni`);
  return `${base} (${parti.join(', ')})`;
}

/**
 * @param {{ creati: number, abbinati: number, ignorati: number, aspettanoTerreno: number, multiSuTerreni?: number[] }} c
 * @returns {string}
 */
export function testoRiepilogoProposte(c) {
  const parti = [
    `${c.creati} da creare`,
    testoConteggioAbbinati(c.abbinati, c.multiSuTerreni || []),
    `${c.ignorati} da lasciare stare`
  ];
  if (c.aspettanoTerreno === 1) {
    parti.push('1 appezzamento aspetta che tu scelga il terreno');
  } else if (c.aspettanoTerreno > 1) {
    parti.push(
      `${c.aspettanoTerreno} appezzamenti aspettano che tu scelga il terreno`
    );
  }
  return `In conferma: ${parti.join(', ')}.`;
}

/**
 * Messaggio agricolo per righe spuntate senza terreno.
 * @param {Array<object>} incompleti
 * @returns {string}
 */
export function messaggioAppezzamentiSenzaTerreno(incompleti) {
  const ids = (incompleti || [])
    .map((p) => (p && p.idAppezzamento != null ? String(p.idAppezzamento) : ''))
    .filter(Boolean);
  if (ids.length === 0) {
    return 'Ci sono appezzamenti spuntati senza un terreno scelto. Scegli il terreno, oppure togli la spunta se non vuoi portarli dentro.';
  }
  if (ids.length === 1) {
    return `L'appezzamento ${ids[0]} è spuntato, ma non hai ancora scelto a quale terreno abbinarlo. Scegli il terreno, oppure togli la spunta se non vuoi portarlo dentro.`;
  }
  if (ids.length === 2) {
    return `Gli appezzamenti ${ids[0]} e ${ids[1]} sono spuntati, ma non hai ancora scelto a quale terreno abbinarli. Scegli il terreno, oppure togli la spunta se non vuoi portarli dentro.`;
  }
  const last = ids[ids.length - 1];
  const rest = ids.slice(0, -1).join(', ');
  return `Gli appezzamenti ${rest} e ${last} sono spuntati, ma non hai ancora scelto a quale terreno abbinarli. Scegli il terreno, oppure togli la spunta se non vuoi portarli dentro.`;
}

/**
 * Suggerimento dopo aver creato terreni nuovi dall'import.
 * @returns {string}
 */
export function messaggioSuggerimentoDividiTerreno() {
  return 'Se in un appezzamento hai più varietà, apri il terreno e usa Dividi terreno';
}

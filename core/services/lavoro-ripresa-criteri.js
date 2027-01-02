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

function testoPulito(valore) {
  return String(valore == null ? '' : valore).trim();
}

function eRinvioMaltempo(prev) {
  const motivo = testoPulito(prev && prev.motivo).toLowerCase();
  const causa = testoPulito(prev && prev.sospensioneCausa).toLowerCase();
  return motivo === 'maltempo' || causa.startsWith('maltempo');
}

function eSospesoPerAssenza(prev) {
  const stato = testoPulito(prev && prev.stato);
  return stato === 'sospeso_assenza' || stato === 'in_standby';
}

function notaSenzaIdTecnici(note, ids) {
  let testo = testoPulito(note);
  if (!testo) return '';
  (ids || []).forEach((id) => {
    const pulito = testoPulito(id);
    if (pulito) testo = testo.split(pulito).join('').replace(/\s{2,}/g, ' ').trim();
  });
  return testo.replace(/\(\s*\)/g, '').replace(/\s+\./g, '.').trim();
}

function noteSenzaFrasiRipresa(note) {
  return testoPulito(note)
    .replace(/Ripresa di lavoro (?:rinviato per maltempo|sospeso per assenza|sospeso)\.?\s*/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+\./g, '.')
    .trim();
}

/**
 * Nota della ripresa in linguaggio agricolo, senza ID Firestore.
 * I collegamenti tecnici restano in `ripresaDaLavoroId` / `lavoroRadiceId`.
 * @param {object|null|undefined} prev
 * @returns {string}
 */
export function costruisciNoteRipresa(prev) {
  const p = prev && typeof prev === 'object' ? prev : {};
  let testa;
  if (eRinvioMaltempo(p)) {
    testa = 'Ripresa di lavoro rinviato per maltempo.';
  } else if (eSospesoPerAssenza(p)) {
    testa = 'Ripresa di lavoro sospeso per assenza.';
  } else {
    testa = 'Ripresa di lavoro sospeso.';
  }

  const ids = [p.id, p.lavoroSospesoId, p.ripresaDaLavoroId, p.lavoroRadiceId];
  const causa = notaSenzaIdTecnici(p.sospensioneCausa || p.standbyCausa, ids);
  const notePrev = noteSenzaFrasiRipresa(notaSenzaIdTecnici(p.note, ids));
  const parti = [testa];

  if (causa && !eRinvioMaltempo(p) && !eSospesoPerAssenza(p)) {
    const giaNellaNota = notePrev.toLowerCase().includes(causa.toLowerCase());
    if (!giaNellaNota) parti.push(causa.endsWith('.') ? causa : `${causa}.`);
  } else if (causa && eRinvioMaltempo(p) && causa.toLowerCase() !== 'maltempo') {
    if (!notePrev.toLowerCase().includes(causa.toLowerCase())) {
      parti.push(causa.endsWith('.') ? causa : `${causa}.`);
    }
  }

  if (notePrev) {
    const gia = parti.join(' ').toLowerCase();
    if (!gia.includes(notePrev.toLowerCase())) parti.push(notePrev);
  }

  return parti.filter(Boolean).join(' ');
}

/**
 * Superficie obiettivo e lavorata, stessa regola in lista, dettaglio, mobile e riepiloghi.
 * Sulla ripresa l'obiettivo è la quota ettari (fallback: superficie del terreno).
 * @param {object|null|undefined} lavoro
 * @param {number|null|undefined} superficieTerreno
 * @returns {{ superficieObiettivo: number, superficieLavorata: number, percentuale: number }}
 */
export function calcolaProgressoSuperficieLavoro(lavoro, superficieTerreno) {
  const terreno = Number(superficieTerreno);
  const superficieCampo = Number.isFinite(terreno) && terreno > 0 ? terreno : 0;
  const isRipresa = Boolean(lavoro && lavoro.ripresaDaLavoroId);
  let obiettivo = superficieCampo;
  if (isRipresa) {
    const quota = quotaEttariRipresa(lavoro);
    obiettivo = quota != null && quota > 0 ? quota : superficieCampo;
  }

  const stato = String((lavoro && lavoro.stato) || '');
  const completatoPieno = stato === 'completato' && !(lavoro && lavoro.completamentoParziale);
  let lavorata;
  if (isRipresa) {
    lavorata = completatoPieno
      ? obiettivo
      : (Number(lavoro && lavoro.superficieTotaleLavorata) || 0);
  } else {
    lavorata = Number(lavoro && (lavoro.superficieTotaleLavorata || lavoro.superficieLavorata)) || 0;
    if (completatoPieno && obiettivo > 0 && !(lavorata > 0)) lavorata = obiettivo;
  }
  if (!Number.isFinite(lavorata) || lavorata < 0) lavorata = 0;
  const percentuale = obiettivo > 0 ? Math.round((lavorata / obiettivo) * 100) : 0;
  return {
    superficieObiettivo: obiettivo,
    superficieLavorata: lavorata,
    percentuale: Math.min(100, Math.max(0, percentuale))
  };
}

/** Stesso arrotondamento della UI (un decimale). */
export function percentualeArrotondataComeUi(percentuale) {
  const n = Number(percentuale);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10) / 10;
}

/**
 * True se la percentuale mostrata è 100% e il lavoro può passare in attesa di approvazione.
 * @param {number} percentuale
 * @param {string} [stato]
 */
export function lavoroRaggiungeCentoPerCentoUi(percentuale, stato) {
  const s = String(stato || '');
  if (s === 'completato' || s === 'completato_da_approvare') return false;
  return percentualeArrotondataComeUi(percentuale) >= 100;
}

/**
 * Padri che hanno già una ripresa collegata (figli `annullato` esclusi).
 * Va calcolato sulla lista completa, non su quella filtrata.
 * @param {Array<{ id?: string, stato?: string, ripresaDaLavoroId?: string|null }>|null|undefined} allLavoriList
 * @returns {Map<string, object>}
 */
export function mappaPadriConRipresa(allLavoriList) {
  const mappa = new Map();
  (Array.isArray(allLavoriList) ? allLavoriList : []).forEach((lav) => {
    if (!lav || !lav.ripresaDaLavoroId) return;
    if (String(lav.stato || '') === 'annullato') return;
    const padreId = String(lav.ripresaDaLavoroId);
    if (!padreId || mappa.has(padreId)) return;
    mappa.set(padreId, lav);
  });
  return mappa;
}

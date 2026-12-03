/**
 * Ettari distinti per terreno (KPI «Superficie servita» CT).
 * Non somma passaggi di lavorazioni diverse sullo stesso terreno.
 *
 * @module shared/js/ettari-distinti-terreni
 */

/**
 * @param {Array<{ terrenoId?: *, superficieTotaleLavorata?: *, ettari?: * }>} lavoriAnnata
 * @param {Map<string, object>|Record<string, object>|null|undefined} terreniById
 * @returns {number}
 */
export function resolveEttariDistintiTerreni(lavoriAnnata, terreniById) {
  const resolveTerreno = (id) => {
    if (!id || !terreniById) return null;
    if (terreniById instanceof Map) return terreniById.get(String(id)) || null;
    return terreniById[String(id)] || null;
  };

  /** @type {Map<string, { superficieTerreno: number, maxLavorata: number }>} */
  const byTerreno = new Map();
  let senzaTerreno = 0;

  for (const lav of lavoriAnnata || []) {
    if (!lav) continue;
    const tid = lav.terrenoId != null && String(lav.terrenoId).trim()
      ? String(lav.terrenoId)
      : '';
    const lavorataRaw = lav.superficieTotaleLavorata != null
      ? Number(lav.superficieTotaleLavorata)
      : (lav.ettari != null ? Number(lav.ettari) : 0);
    const lavOk = Number.isFinite(lavorataRaw) && lavorataRaw > 0 ? lavorataRaw : 0;

    if (!tid) {
      senzaTerreno += lavOk;
      continue;
    }

    let row = byTerreno.get(tid);
    if (!row) {
      const terreno = resolveTerreno(tid);
      const fromTerr = terreno && terreno.superficie != null
        ? Number(terreno.superficie)
        : 0;
      row = {
        superficieTerreno: (Number.isFinite(fromTerr) && fromTerr > 0) ? fromTerr : 0,
        maxLavorata: 0
      };
      byTerreno.set(tid, row);
    }
    if (lavOk > row.maxLavorata) row.maxLavorata = lavOk;
  }

  let tot = senzaTerreno;
  for (const row of byTerreno.values()) {
    tot += row.superficieTerreno > 0 ? row.superficieTerreno : row.maxLavorata;
  }
  return Math.round(tot * 100) / 100;
}

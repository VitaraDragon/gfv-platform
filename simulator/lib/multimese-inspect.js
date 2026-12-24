/**
 * Controlli seed multi-mese: weekend, GPS guasti, zone escluse, hub trattamenti.
 * @module simulator/lib/multimese-inspect
 */

async function listCol(db, tenantId, name) {
  const snap = await db.collection(`tenants/${tenantId}/${name}`).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

function isoDay(value) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  if (typeof value.toDate === 'function') {
    const d = value.toDate();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${day}`;
  }
  return '';
}

function isWeekend(iso) {
  if (!iso) return false;
  const day = new Date(`${iso}T12:00:00`).getDay();
  return day === 0 || day === 6;
}

/**
 * @param {import('firebase-admin/firestore').Firestore} db
 * @param {string} tenantId
 * @param {{ requireGps?: boolean, requireZone?: boolean, requireOrticole?: boolean, requireHub?: boolean }} [opts]
 */
export async function inspectMultimeseSeed(db, tenantId, opts = {}) {
  const errors = [];
  const attivita = await listCol(db, tenantId, 'attivita');
  const giorni = attivita.map((a) => isoDay(a.data)).filter(Boolean);
  const weekend = giorni.filter(isWeekend);
  if (attivita.length && weekend.length < 1) {
    errors.push('nessuna attività di sabato o domenica');
  }

  const guasti = await listCol(db, tenantId, 'guasti');
  const guastiGps = guasti.filter((g) => g.posizioneRilevamento?.lat != null && g.coordinateProblema?.lat != null);
  if (opts.requireGps && guasti.length && guastiGps.length < 1) {
    errors.push('guasti senza posizione GPS');
  }

  const terreni = await listCol(db, tenantId, 'terreni');
  const conZone = terreni.filter((t) => {
    const vm = t.vendemmiaMeccanica?.['2026'] || t.vendemmiaMeccanica?.[2026];
    return Array.isArray(vm?.zoneEscluse) && vm.zoneEscluse.length > 0
      && vm.ettariEsclusi != null
      && vm.ettariTotaliSnapshot != null
      && vm.ettariVendemmiati != null;
  });
  if (opts.requireZone && conZone.length < 1) {
    errors.push('mancano zone escluse in vendemmia meccanica');
  }
  for (const t of conZone) {
    const vm = t.vendemmiaMeccanica['2026'] || t.vendemmiaMeccanica[2026];
    const netti = Math.round((Number(vm.ettariTotaliSnapshot) - Number(vm.ettariEsclusi)) * 100) / 100;
    if (Math.abs(Number(vm.ettariVendemmiati) - Math.max(0, netti)) > 0.02) {
      errors.push(`terreno "${t.nome}": ettari vendemmiati non tornano con le zone escluse`);
    }
  }

  const orticole = await listCol(db, tenantId, 'orticole');
  if (opts.requireOrticole && orticole.length < 2) {
    errors.push(`pochi cicli orticole (${orticole.length})`);
  }

  let hubCompilati = 0;
  let hubDaCompilare = 0;
  const vigneti = await listCol(db, tenantId, 'vigneti');
  for (const v of vigneti) {
    const snap = await db.collection(`tenants/${tenantId}/vigneti/${v.id}/trattamenti`).get();
    for (const d of snap.docs) {
      const row = d.data();
      if (row.prodotti?.length || row.prodotto) hubCompilati += 1;
      else hubDaCompilare += 1;
    }
  }
  if (opts.requireHub && hubCompilati < 1) {
    errors.push('hub trattamenti: nessuna riga compilata');
  }

  const macchine = await listCol(db, tenantId, 'macchine');
  const oggi = new Date();
  oggi.setHours(0, 0, 0, 0);
  let scadute = 0;
  let vicine = 0;
  let aPosto = 0;
  for (const m of macchine) {
    const raw = m.prossimaManutenzione || m.prossimaRevisione || m.prossimaAssicurazione;
    if (!raw) continue;
    const d = raw.toDate ? raw.toDate() : new Date(raw);
    if (Number.isNaN(d.getTime())) continue;
    d.setHours(0, 0, 0, 0);
    const giorniDiff = Math.ceil((d - oggi) / (1000 * 60 * 60 * 24));
    if (giorniDiff < 0) scadute += 1;
    else if (giorniDiff <= 30) vicine += 1;
    else aPosto += 1;
  }

  return {
    ok: errors.length === 0,
    errors,
    counts: {
      attivita: attivita.length,
      attivitaWeekend: weekend.length,
      guasti: guasti.length,
      guastiGps: guastiGps.length,
      terreniVmZoneEscluse: conZone.length,
      cicliOrticole: orticole.length,
      hubCompilati,
      hubDaCompilare,
      scadenzeScadute: scadute,
      scadenzeVicine: vicine,
      scadenzeAPosto: aPosto
    }
  };
}

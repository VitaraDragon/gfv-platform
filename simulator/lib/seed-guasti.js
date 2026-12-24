/**
 * Seed guasti parco macchine — mix grave/non-grave/aperto/risolto (allineato app).
 * @module simulator/lib/seed-guasti
 */

import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { addTenantDocument } from './firestore-write.js';
import { requireSimTenantId, requireSimUserId, getSimProfile } from './sim-context.js';
import { generaGiorniLavorativi } from '../generators/date-calendario.js';
import { isScenarioMultimeseCompleto, isScenarioMultimeseDiario } from './load-template.js';

/**
 * @param {import('firebase-admin/firestore').Firestore} db
 * @param {{ trattori?: Array<{id:string}>, attrezzi?: Array<{id:string}>, userId?: string, count?: number }} [options]
 */
export async function seedGuastiDemo(db, options = {}) {
  const tenantId = requireSimTenantId();
  const userId = options.userId || requireSimUserId();
  const profile = getSimProfile();
  const q = profile?.template?.quantities || {};
  const count = options.count ?? q.guasti ?? 0;
  if (count <= 0) {
    return { guasti: [], counts: { guasti: 0, guastiAperti: 0 } };
  }

  const trattori = options.trattori || [];
  const attrezzi = options.attrezzi || [];
  if (!trattori.length && !attrezzi.length) {
    throw new Error('seedGuastiDemo: servono trattori o attrezzi');
  }

  const trattoreId = trattori[0]?.id;
  const attrezzoIds = attrezzi.map((a) => a.id).filter(Boolean);
  const attrezzo1 = attrezzoIds[0];
  const attrezzo2 = attrezzoIds[1] || attrezzo1;

  /** @type {Array<object>} */
  const profiles = [
    {
      tipoGuasto: 'macchina',
      gravita: 'grave',
      dettagli: 'Perdita olio motore — trattore fermo in campo (seed GFV Farm Simulator)',
      macchinaId: trattoreId,
      attrezzoId: null,
      componenteGuasto: 'trattore',
      stato: 'in-attesa',
      risolto: false,
      macchinaStato: 'guasto'
    },
    {
      tipoGuasto: 'macchina',
      gravita: 'non-grave',
      dettagli: 'Idraulica lenta — attrezzo utilizzabile con cautela (seed sim)',
      macchinaId: trattoreId,
      attrezzoId: attrezzo1,
      componenteGuasto: 'attrezzo',
      stato: 'in-attesa',
      risolto: false,
      macchinaStato: 'guasto-lavoro-in-corso',
      updateAttrezzoId: attrezzo1
    },
    {
      tipoGuasto: 'macchina',
      gravita: 'non-grave',
      dettagli: 'Usura denti ripper — intervento programmato (seed sim, risolto)',
      macchinaId: trattoreId,
      attrezzoId: attrezzo2,
      componenteGuasto: 'attrezzo',
      stato: 'risolto',
      risolto: true,
      noteRisoluzione: 'Sostituzione denti completata in officina (seed sim)'
    }
  ];

  const guasti = [];
  let guastiAperti = 0;
  const multimese = isScenarioMultimeseCompleto(profile?.template) || isScenarioMultimeseDiario(profile?.template);
  const dates = multimese
    ? generaGiorniLavorativi(profile?.template?.quantities?.attivitaGiorniLavorativi || 90)
    : [];

  // Oltre i 3 profili base: cicla con trattore/attrezzo diversi (lab stress guasti).
  for (let i = 0; i < count; i++) {
    const base = profiles[i % profiles.length];
    const trattoreExtra = trattori[i % Math.max(trattori.length, 1)]?.id || trattoreId;
    const attrezzoExtra = attrezzoIds[i % Math.max(attrezzoIds.length, 1)] || attrezzo1;
    const p = i < profiles.length
      ? base
      : {
          ...base,
          macchinaId: base.macchinaId ? trattoreExtra : null,
          attrezzoId: base.attrezzoId ? attrezzoExtra : null,
          updateAttrezzoId: base.updateAttrezzoId ? attrezzoExtra : undefined,
          dettagli: `${base.dettagli} [#${i + 1}]`,
          // Extra oltre i 3: lascia aperti per stress UI (non ri-marcare risolti in loop)
          stato: i % 2 === 0 ? 'in-attesa' : base.stato,
          risolto: i % 2 === 0 ? false : base.risolto,
          macchinaStato: i % 2 === 0 ? 'guasto' : base.macchinaStato
        };
    const payload = {
      tipoGuasto: p.tipoGuasto,
      gravita: p.gravita,
      dettagli: p.dettagli,
      macchinaId: p.macchinaId || null,
      attrezzoId: p.attrezzoId || null,
      componenteGuasto: p.componenteGuasto || null,
      lavoroId: null,
      segnalatoDa: userId,
      segnalatoIl: FieldValue.serverTimestamp(),
      stato: p.stato,
      risolto: p.risolto,
      simSeed: true
    };
    if (multimese && dates.length) {
      const giorno = dates[Math.min(Math.floor((i * dates.length) / Math.max(count, 1)), dates.length - 1)];
      const lat = 45.51 + (i % 5) * 0.004;
      const lng = 11.71 + (i % 4) * 0.004;
      payload.segnalatoIl = Timestamp.fromDate(new Date(`${giorno}T09:15:00`));
      payload.dataSegnalazione = giorno;
      payload.posizioneRilevamento = {
        lat,
        lng,
        accuracyMeters: 8 + (i % 5),
        source: 'gps'
      };
      payload.coordinateProblema = { lat, lng };
    }
    if (p.risolto) {
      payload.risoltoDa = userId;
      payload.risoltoIl = FieldValue.serverTimestamp();
      payload.noteRisoluzione = p.noteRisoluzione || null;
    }

    const id = await addTenantDocument(db, tenantId, 'guasti', payload);
    guasti.push({ id, ...payload });

    if (!p.risolto) guastiAperti += 1;

    if (p.macchinaStato && p.macchinaId) {
      await db.doc(`tenants/${tenantId}/macchine/${p.macchinaId}`).update({ stato: p.macchinaStato });
    }
    if (p.updateAttrezzoId && p.macchinaStato) {
      await db.doc(`tenants/${tenantId}/macchine/${p.updateAttrezzoId}`).update({ stato: p.macchinaStato });
    }
  }

  return {
    guasti,
    counts: { guasti: guasti.length, guastiAperti }
  };
}

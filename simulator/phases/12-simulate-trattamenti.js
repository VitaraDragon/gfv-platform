/**
 * Fase 12 — Hub Trattamenti: miscele su vigneto, frutteto, seminativo e orticole.
 * Lascia alcune righe da compilare. Gira solo con modulo trattamenti.
 * @module simulator/phases/12-simulate-trattamenti
 */

import { getEmulatorDb } from '../lib/emulator-context.js';
import { addTenantDocument, setTenantDocument } from '../lib/firestore-write.js';
import { hasTrattamentiModule } from '../lib/load-template.js';
import { getSimProfile, requireSimTenantId } from '../lib/sim-context.js';

function miscela(prodotti) {
  const a = prodotti[0] || { id: null, nome: 'Rame ossicloruro' };
  const b = prodotti[1] || a;
  return [
    {
      prodottoId: a.id || null,
      prodotto: a.nome,
      dosaggio: 2.5,
      unitaDosaggio: 'l/ha',
      quantita: 4,
      costo: 52
    },
    {
      prodottoId: b.id || null,
      prodotto: b.nome,
      dosaggio: 1.2,
      unitaDosaggio: 'kg/ha',
      quantita: 2.1,
      costo: 38
    }
  ];
}

async function listCol(db, tenantId, name) {
  const snap = await db.collection(`tenants/${tenantId}/${name}`).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * @param {{ prodotti?: Array }} assets
 */
export async function runSimulateTrattamenti(assets = {}) {
  const profile = getSimProfile();
  const template = profile?.template;
  if (!hasTrattamentiModule(template)) {
    return { counts: emptyCounts() };
  }

  const db = getEmulatorDb();
  const tenantId = requireSimTenantId();
  const prodotti = assets.prodotti?.length
    ? assets.prodotti
    : await listCol(db, tenantId, 'prodotti');
  const mix = miscela(prodotti);

  let compilati = 0;
  let daCompilare = 0;

  const vigneti = await listCol(db, tenantId, 'vigneti');
  for (const vigneto of vigneti) {
    const snap = await db.collection(`tenants/${tenantId}/vigneti/${vigneto.id}/trattamenti`).get();
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const incompleto = !row.prodotti?.length && !row.prodotto;
      if (incompleto) {
        daCompilare += 1;
        continue;
      }
      if (i === 0 || (row.prodotti && row.prodotti.length >= 2)) {
        if (!row.prodotti || row.prodotti.length < 2) {
          await db.doc(`tenants/${tenantId}/vigneti/${vigneto.id}/trattamenti/${row.id}`).set({
            prodotti: mix,
            prodotto: mix.map((p) => p.prodotto).join(', '),
            dosaggio: mix[0].dosaggio,
            unitaDosaggio: mix[0].unitaDosaggio,
            acquaEttolitriPerEttaro: 4,
            giorniCarenza: 14
          }, { merge: true });
        }
        compilati += 1;
      }
    }
  }

  const frutteti = await listCol(db, tenantId, 'frutteti');
  for (const frutteto of frutteti) {
    const snap = await db.collection(`tenants/${tenantId}/frutteti/${frutteto.id}/trattamenti`).get();
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const incompleto = !row.prodotti?.length && !row.prodotto;
      if (incompleto) {
        daCompilare += 1;
        continue;
      }
      if (i === 0 && (!row.prodotti || row.prodotti.length < 2)) {
        await db.doc(`tenants/${tenantId}/frutteti/${frutteto.id}/trattamenti/${row.id}`).set({
          prodotti: mix,
          prodotto: mix.map((p) => p.prodotto).join(', '),
          dosaggio: mix[0].dosaggio,
          unitaDosaggio: mix[0].unitaDosaggio
        }, { merge: true });
      }
      compilati += 1;
    }
  }

  const seminativo = await listCol(db, tenantId, 'trattamentiSeminativo');
  for (let i = 0; i < seminativo.length; i++) {
    const row = seminativo[i];
    if (i === 0 && (!row.prodotti || row.prodotti.length < 2)) {
      await setTenantDocument(db, tenantId, 'trattamentiSeminativo', row.id, {
        prodotti: mix,
        prodotto: mix.map((p) => p.prodotto).join(', ')
      }, { merge: true });
    }
    if (row.prodotti?.length || row.prodotto) compilati += 1;
    else daCompilare += 1;
  }

  const orticole = await listCol(db, tenantId, 'trattamentiOrticole');
  for (const row of orticole) {
    if (row.prodotti?.length || row.prodotto) compilati += 1;
    else daCompilare += 1;
  }

  if (template?.scenarioMultimeseDiario) {
    const diario = await seedDiarioMiscela(db, tenantId, mix, prodotti);
    compilati += diario.compilati;
    daCompilare += diario.daCompilare;
  }

  return {
    counts: {
      trattamentiHubCompilati: compilati,
      trattamentiHubDaCompilare: daCompilare
    }
  };
}

async function seedDiarioMiscela(db, tenantId, mix, prodotti) {
  const attivita = await listCol(db, tenantId, 'attivita');
  const trattamentiAtt = attivita.filter((a) => /trattamento/i.test(String(a.tipoLavoro || '')));
  let compilati = 0;
  let daCompilare = 0;
  const vigneti = await listCol(db, tenantId, 'vigneti');
  const vignetoByTerreno = new Map(vigneti.map((v) => [v.terrenoId, v]));

  for (let i = 0; i < Math.min(trattamentiAtt.length, 6); i++) {
    const att = trattamentiAtt[i];
    const vigneto = vignetoByTerreno.get(att.terrenoId) || vigneti[0];
    if (!vigneto) continue;
    const snap = await db.collection(`tenants/${tenantId}/vigneti/${vigneto.id}/trattamenti`)
      .where('attivitaId', '==', att.id)
      .get();
    const completo = i % 2 === 0;
    const payload = {
      prodotti: completo ? mix : [],
      prodotto: completo ? mix.map((p) => p.prodotto).join(', ') : '',
      dosaggio: completo ? mix[0].dosaggio : '',
      unitaDosaggio: completo ? mix[0].unitaDosaggio : '',
      giorniCarenza: completo ? 10 : null,
      note: completo
        ? 'Miscela diario con semaforo — compilata'
        : 'Trattamento diario da compilare',
      diarioMiscela: completo
        ? { prodotti: mix.map((p) => p.prodotto), semaforo: 'verde' }
        : { prodotti: [], semaforo: 'da_compilare' }
    };
    if (!snap.empty) {
      await db.doc(`tenants/${tenantId}/vigneti/${vigneto.id}/trattamenti/${snap.docs[0].id}`).set(payload, { merge: true });
    } else {
      await addTenantDocument(db, tenantId, `vigneti/${vigneto.id}/trattamenti`, {
        vignetoId: vigneto.id,
        attivitaId: att.id,
        data: att.data,
        tipoTrattamento: 'fitosanitario',
        ...payload
      });
    }
    if (completo) compilati += 1;
    else daCompilare += 1;
  }

  return { compilati, daCompilare, prodottiUsati: prodotti.length };
}

function emptyCounts() {
  return {
    trattamentiHubCompilati: 0,
    trattamentiHubDaCompilare: 0
  };
}

/**
 * Fase 13 — Extra multi-mese: zone escluse VM, lavoro rinviato, abbonamento, notifiche.
 * Gira solo sui template scenarioMultimeseCompleto o scenarioMultimeseDiario.
 * Nessuna chiamata Stripe: solo documenti sugli emulatori.
 * @module simulator/phases/13-simulate-multimese-extra
 */

import { Timestamp } from 'firebase-admin/firestore';
import { generaGiorniLavorativi } from '../generators/date-calendario.js';
import { getEmulatorDb } from '../lib/emulator-context.js';
import { addTenantDocument, setTenantDocument } from '../lib/firestore-write.js';
import {
  isScenarioMultimeseCompleto,
  isScenarioMultimeseDiario
} from '../lib/load-template.js';
import { getSimProfile, requireSimTenantId, requireSimUserId } from '../lib/sim-context.js';

function ettariNetti(totale, esclusi) {
  const total = Math.max(0, Number(totale) || 0);
  const excl = Math.max(0, Number(esclusi) || 0);
  return Math.max(0, Math.round((total - excl) * 100) / 100);
}

function zonaDentro(terreno) {
  const poly = Array.isArray(terreno.polygonCoords) ? terreno.polygonCoords : [];
  if (poly.length >= 3) {
    const lat = poly.reduce((s, p) => s + Number(p.lat), 0) / poly.length;
    const lng = poly.reduce((s, p) => s + Number(p.lng), 0) / poly.length;
    const d = 0.00025;
    return {
      coordinates: [
        { lat: lat - d, lng: lng - d },
        { lat: lat - d, lng: lng + d },
        { lat: lat + d, lng: lng + d },
        { lat: lat + d, lng: lng - d }
      ]
    };
  }
  const lat = Number(terreno.coordinate?.lat) || 45.5;
  const lng = Number(terreno.coordinate?.lng) || 11.7;
  const d = 0.00025;
  return {
    coordinates: [
      { lat: lat - d, lng: lng - d },
      { lat: lat - d, lng: lng + d },
      { lat: lat + d, lng: lng + d }
    ]
  };
}

async function listCol(db, tenantId, name) {
  const snap = await db.collection(`tenants/${tenantId}/${name}`).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function runSimulateMultimeseExtra() {
  const profile = getSimProfile();
  const template = profile?.template;
  if (!isScenarioMultimeseCompleto(template) && !isScenarioMultimeseDiario(template)) {
    return { counts: emptyCounts() };
  }

  const db = getEmulatorDb();
  const tenantId = requireSimTenantId();
  const userId = requireSimUserId();
  const dates = generaGiorniLavorativi(template?.quantities?.attivitaGiorniLavorativi || 90);
  const meta = dates[Math.floor(dates.length / 2)];

  let zone = { terreniVmZoneEscluse: 0 };
  if (isScenarioMultimeseCompleto(template)) {
    zone = await seedZoneEscluse(db, tenantId);
  }

  const rinviati = isScenarioMultimeseCompleto(template)
    ? await seedLavoroRinviato(db, tenantId, dates)
    : { lavoriRinviati: 0 };

  const economia = await seedAbbonamento(db, tenantId, dates, meta, template);
  const notifiche = await seedNotifiche(db, tenantId, userId, dates);

  return {
    counts: {
      ...zone,
      ...rinviati,
      ...economia,
      ...notifiche
    }
  };
}

async function seedZoneEscluse(db, tenantId) {
  const terreni = await listCol(db, tenantId, 'terreni');
  const vite = terreni.filter((t) => /vite/i.test(String(t.coltura || '')));
  let n = 0;
  for (let i = 0; i < vite.length; i++) {
    const t = vite[i];
    const superficie = Number(t.superficie) || 1;
    const esclusi = i % 2 === 0 ? 0.18 : 0.09;
    const zona = zonaDentro(t);
    const stato = {
      inPiano: true,
      vendemmiato: i % 3 === 0,
      dataVendemmia: i % 3 === 0 ? '2026-09-18' : null,
      zoneEscluse: [zona],
      ettariEsclusi: esclusi,
      ettariTotaliSnapshot: superficie,
      ettariVendemmiati: ettariNetti(superficie, esclusi),
      lavoroId: t.vendemmiaMeccanica?.['2026']?.lavoroId || null,
      preventivoId: t.vendemmiaMeccanica?.['2026']?.preventivoId || null
    };
    await setTenantDocument(db, tenantId, 'terreni', t.id, {
      tipoPalo: t.tipoPalo || (i % 2 === 0 ? 'cemento' : 'ferro'),
      sestoImpianto: t.sestoImpianto || { distanzaFile: 2.5, distanzaCeppo: 1.0 },
      vendemmiaMeccanica: {
        ...(t.vendemmiaMeccanica || {}),
        2026: stato
      }
    }, { merge: true });
    n += 1;
  }
  return { terreniVmZoneEscluse: n };
}

async function seedLavoroRinviato(db, tenantId, dates) {
  const lavori = await listCol(db, tenantId, 'lavori');
  if (!lavori.length) return { lavoriRinviati: 0 };
  const target = lavori[0];
  await setTenantDocument(db, tenantId, 'lavori', target.id, {
    stato: 'rinviato',
    motivoRinvio: 'Pioggia',
    note: `${target.note || ''} — Rinviato per pioggia`.trim()
  }, { merge: true });
  return { lavoriRinviati: 1, dataRinvio: dates[Math.min(20, dates.length - 1)] };
}

async function seedAbbonamento(db, tenantId, dates, meta, template) {
  const inizio = dates[0];
  const fine = dates[dates.length - 1];
  await db.doc(`tenants/${tenantId}`).set({
    manodoperaModuloOsservato: true,
    stripeSubscriptionId: 'sub_sim_multimese_emulator',
    stripeCustomerId: 'cus_sim_multimese_emulator',
    stripeStatus: 'active',
    stripeAddons: {
      manodopera: {
        type: 'module',
        status: 'active',
        currentPeriodStart: inizio,
        currentPeriodEnd: fine,
        cancelAtPeriodEnd: false
      }
    },
    simAbbonamento: {
      periodoInizio: inizio,
      periodoFine: fine,
      rinnovoScadeAMeta: meta,
      fonte: 'emulator-seed',
      stripeLive: false
    }
  }, { merge: true });

  await addTenantDocument(db, tenantId, 'fatture', {
    numero: 'SIM-2026-001',
    data: inizio,
    importo: 120,
    stato: 'pagata',
    descrizione: 'Canone moduli — inizio periodo simulato',
    simSeed: true
  });
  await addTenantDocument(db, tenantId, 'fatture', {
    numero: 'SIM-2026-002',
    data: meta,
    importo: 45,
    stato: 'in_scadenza',
    descrizione: 'Rinnovo Manodopera a metà simulazione (solo emulatori)',
    simSeed: true,
    scadenzaRinnovo: meta
  });

  return {
    fattureSeed: 2,
    rinnovoScadeAMeta: meta,
    diarioTenant: !!template?.scenarioMultimeseDiario
  };
}

async function seedNotifiche(db, tenantId, userId, dates) {
  const tipi = [
    { type: 'scadenza_macchina', titolo: 'Tagliando in scadenza', giorno: dates[Math.min(5, dates.length - 1)] },
    { type: 'allerta_meteo', titolo: 'Pioggia prevista in campo', giorno: dates[Math.min(12, dates.length - 1)] },
    { type: 'assegnazione_lavoro', titolo: 'Nuovo lavoro assegnato', giorno: dates[Math.min(3, dates.length - 1)] }
  ];
  let n = 0;
  for (const row of tipi) {
    await addTenantDocument(db, tenantId, 'notificationEvents', {
      type: row.type,
      status: 'sent',
      recipientUserId: userId,
      sourceId: `sim-${row.type}`,
      titolo: row.titolo,
      createdAt: Timestamp.fromDate(new Date(`${row.giorno}T08:00:00`)),
      simSeed: true
    });
    n += 1;
  }
  return { notificheSeed: n };
}

function emptyCounts() {
  return {
    terreniVmZoneEscluse: 0,
    lavoriRinviati: 0,
    fattureSeed: 0,
    notificheSeed: 0
  };
}

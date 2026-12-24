/**
 * Fase 11 — Orticole: terreni, cicli, impianti, lavorazioni, irrigazioni, raccolte, trattamenti.
 * Gira solo se il template ha il modulo orticole.
 * @module simulator/phases/11-simulate-orticole
 */

import { generaGiorniLavorativi } from '../generators/date-calendario.js';
import { getEmulatorDb } from '../lib/emulator-context.js';
import { addTenantDocument } from '../lib/firestore-write.js';
import { hasOrticoleModule } from '../lib/load-template.js';
import { getSimProfile, requireSimTenantId } from '../lib/sim-context.js';

const CAMPAGNA = '2026/2027';

const APPEZZAMENTI = [
  { nome: 'Orto del Pomodoro', coltura: 'Pomodoro', superficie: 1.4, tipoCampo: 'pianura', tipoImpianto: 'trapianto', varieta: 'San Marzano' },
  { nome: 'Orto delle Zucchine', coltura: 'Zucchine', superficie: 0.9, tipoCampo: 'pianura', tipoImpianto: 'semina', varieta: 'President' }
];

function pickDate(dates, index) {
  return dates[Math.min(Math.max(index, 0), dates.length - 1)];
}

function weekendDates(dates) {
  return dates.filter((d) => {
    const day = new Date(`${d}T12:00:00`).getDay();
    return day === 0 || day === 6;
  });
}

/**
 * @param {{ trattori?: Array, attrezzi?: Array, prodotti?: Array }} assets
 */
export async function runSimulateOrticole(assets = {}) {
  const profile = getSimProfile();
  const template = profile?.template;
  if (!hasOrticoleModule(template)) {
    return { counts: emptyCounts(), terreni: [] };
  }

  const db = getEmulatorDb();
  const tenantId = requireSimTenantId();
  const dates = generaGiorniLavorativi(template?.quantities?.attivitaGiorniLavorativi || 90);
  const weekends = weekendDates(dates);
  const trattore = assets.trattori?.[0] || null;
  const attrezzo = assets.attrezzi?.[0] || null;
  const prodotti = assets.prodotti || [];
  const fitofarmaco = prodotti.find((p) => p.nome) || { id: null, nome: 'Rame ossicloruro' };
  const secondo = prodotti[1] || fitofarmaco;

  const terreni = [];
  for (let i = 0; i < APPEZZAMENTI.length; i++) {
    const plot = APPEZZAMENTI[i];
    const lat = 45.48 + i * 0.01;
    const lng = 11.68 + i * 0.01;
    const delta = 0.0012;
    const id = await addTenantDocument(db, tenantId, 'terreni', {
      nome: plot.nome,
      superficie: plot.superficie,
      coltura: plot.coltura,
      colturaCategoria: 'ortive',
      podere: 'Orticole',
      tipoCampo: plot.tipoCampo,
      tipoPossesso: 'proprieta',
      clienteId: null,
      coordinate: { lat, lng },
      polygonCoords: [
        { lat: lat - delta, lng: lng - delta },
        { lat: lat - delta, lng: lng + delta },
        { lat: lat + delta, lng: lng + delta },
        { lat: lat + delta, lng: lng - delta }
      ]
    });
    terreni.push({ id, ...plot });
  }

  let campagne = 0;
  let impianti = 0;
  let lavorazioni = 0;
  let irrigazioni = 0;
  let raccolte = 0;
  let trattamenti = 0;

  for (let i = 0; i < terreni.length; i++) {
    const terreno = terreni[i];
    const dataImpianto = pickDate(dates, 4 + i * 3);
    const campagnaId = await addTenantDocument(db, tenantId, 'orticole', {
      terrenoId: terreno.id,
      settoreId: null,
      campagna: CAMPAGNA,
      ciclo: 1,
      colturaId: null,
      colturaNome: terreno.coltura,
      varieta: terreno.varieta,
      superficieEttari: terreno.superficie,
      resaPrevistaQliHa: terreno.coltura === 'Pomodoro' ? 650 : 280,
      tipoImpianto: terreno.tipoImpianto,
      dataImpiantoPrevista: dataImpianto,
      dataRaccoltaPrevista: pickDate(dates, dates.length - 8),
      destinazionePrevista: 'mercato',
      stato: 'in_ciclo',
      note: `Ciclo orticolo simulato — ${terreno.coltura}`
    });
    campagne += 1;

    await addTenantDocument(db, tenantId, 'semineOrticole', {
      campagnaId,
      dataImpianto,
      dataSemina: dataImpianto,
      tipoImpianto: terreno.tipoImpianto,
      varieta: terreno.varieta,
      doseSeme: terreno.tipoImpianto === 'semina' ? 4 : null,
      unitaDose: terreno.tipoImpianto === 'semina' ? 'kg/ha' : null,
      densitaPianteHa: terreno.tipoImpianto === 'trapianto' ? 28000 : null,
      note: `Impianto simulato — ${terreno.coltura}`,
      terrenoId: terreno.id,
      campagna: CAMPAGNA,
      colturaId: null,
      colturaNome: terreno.coltura
    });
    impianti += 1;

    const giorniLavoro = [
      pickDate(dates, 10 + i),
      weekends[i] || pickDate(dates, 18 + i),
      pickDate(dates, 28 + i * 2),
      weekends[Math.min(weekends.length - 1, 2 + i)] || pickDate(dates, 40 + i)
    ];

    for (let g = 0; g < giorniLavoro.length; g++) {
      const data = giorniLavoro[g];
      const tipoLavoro = g === 1 ? 'Irrigazione a goccia' : (g === 3 ? 'Raccolta' : 'Erpicatura');
      const attivitaId = await addTenantDocument(db, tenantId, 'attivita', {
        data,
        terrenoId: terreno.id,
        terrenoNome: terreno.nome,
        tipoLavoro,
        coltura: terreno.coltura,
        orarioInizio: '07:00',
        orarioFine: '11:30',
        pauseMinuti: 30,
        oreNette: 4,
        note: `Orticole — ${tipoLavoro} su ${terreno.coltura}`,
        macchinaId: tipoLavoro === 'Erpicatura' ? (trattore?.id || null) : null,
        attrezzoId: tipoLavoro === 'Erpicatura' ? (attrezzo?.id || null) : null,
        oreMacchina: tipoLavoro === 'Erpicatura' && trattore ? 4 : null,
        costoManodopera: 60,
        costoMacchine: tipoLavoro === 'Erpicatura' && trattore ? 140 : 0
      });
      lavorazioni += 1;

      if (tipoLavoro === 'Irrigazione a goccia') {
        await addTenantDocument(db, tenantId, 'irrigazioniOrticole', {
          campagnaId,
          terrenoId: terreno.id,
          lavoroId: null,
          attivitaId,
          data,
          tipoLavoro,
          metodo: 'a_goccia',
          volumeM3: 42 + i * 8,
          unitaVolume: 'm3',
          superficieEttari: terreno.superficie,
          costoManodopera: 60,
          costoMacchina: 0,
          costoTotale: 60,
          note: `Irrigazione simulata — ${terreno.coltura}`
        });
        irrigazioni += 1;
      }

      if (tipoLavoro === 'Raccolta') {
        const qli = Math.round(terreno.superficie * (terreno.coltura === 'Pomodoro' ? 180 : 90));
        await addTenantDocument(db, tenantId, 'raccolteOrticole', {
          campagnaId,
          terrenoId: terreno.id,
          lavoroId: null,
          attivitaId,
          data,
          tipoLavoro,
          varieta: terreno.varieta,
          quantitaQli: qli,
          quantitaEttari: terreno.superficie,
          resaQliHa: Math.round((qli / terreno.superficie) * 100) / 100,
          destinazione: 'mercato',
          costoManodopera: 60,
          costoMacchina: 0,
          costoTotale: 60,
          note: `Raccolta simulata — ${terreno.coltura}`
        });
        raccolte += 1;
      }
    }

    const dataTrattamento = pickDate(dates, 22 + i * 5);
    const attivitaTrattId = await addTenantDocument(db, tenantId, 'attivita', {
      data: dataTrattamento,
      terrenoId: terreno.id,
      terrenoNome: terreno.nome,
      tipoLavoro: 'Trattamento',
      coltura: terreno.coltura,
      orarioInizio: '06:30',
      orarioFine: '10:00',
      pauseMinuti: 20,
      oreNette: 3.2,
      note: `Trattamento orticolo — ${terreno.coltura}`,
      macchinaId: trattore?.id || null,
      attrezzoId: attrezzo?.id || null,
      oreMacchina: trattore ? 3.2 : null,
      costoManodopera: 48,
      costoMacchine: trattore ? 112 : 0
    });

    const completo = i === 0;
    await addTenantDocument(db, tenantId, 'trattamentiOrticole', {
      campagnaId,
      terrenoId: terreno.id,
      lavoroId: null,
      attivitaId: attivitaTrattId,
      data: dataTrattamento,
      tipoLavoro: 'Trattamento',
      tipoTrattamento: 'fitosanitario',
      prodotto: completo ? `${fitofarmaco.nome}, ${secondo.nome}` : '',
      dosaggio: completo ? 2.2 : null,
      unitaDosaggio: completo ? 'l/ha' : null,
      prodotti: completo
        ? [
            {
              prodottoId: fitofarmaco.id || null,
              prodotto: fitofarmaco.nome,
              dosaggio: 2.2,
              unitaDosaggio: 'l/ha',
              quantita: 3.1,
              costo: 48
            },
            {
              prodottoId: secondo.id || null,
              prodotto: secondo.nome,
              dosaggio: 1.4,
              unitaDosaggio: 'kg/ha',
              quantita: 1.9,
              costo: 36
            }
          ]
        : [],
      superficieTrattata: terreno.superficie,
      superficieDaAnagrafeTerreno: true,
      giorniCarenza: completo ? 7 : null,
      costoProdotto: completo ? 84 : 0,
      costoManodopera: 48,
      costoMacchina: trattore ? 112 : 0,
      costoTotale: completo ? 244 : 160,
      note: completo
        ? `Miscela orticola compilata — ${terreno.coltura}`
        : `Trattamento orticolo da compilare — ${terreno.coltura}`,
      condizioniMeteo: null,
      coperturaTerreno: 'completa',
      operatore: 'Titolare',
      magazzinoMovimentoIds: []
    });
    trattamenti += 1;
  }

  return {
    terreni,
    counts: {
      terreniOrticole: terreni.length,
      campagneOrticole: campagne,
      impiantiOrticole: impianti,
      lavorazioniOrticole: lavorazioni,
      irrigazioniOrticole: irrigazioni,
      raccolteOrticole: raccolte,
      trattamentiOrticole: trattamenti
    }
  };
}

function emptyCounts() {
  return {
    terreniOrticole: 0,
    campagneOrticole: 0,
    impiantiOrticole: 0,
    lavorazioniOrticole: 0,
    irrigazioniOrticole: 0,
    raccolteOrticole: 0,
    trattamentiOrticole: 0
  };
}

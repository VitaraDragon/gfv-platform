/**
 * Resoconto testuale run simulatore.
 * @module simulator/lib/report
 */

export function formatSuccessReport(result) {
  const lines = [
    '=== GFV Farm Simulator — Run completato ===',
    `Template: ${result.templateId}`,
    `Run ID: ${result.runId}`,
    'Esito: SUCCESS',
    '',
    `Azienda: ${result.aziendaNome}`,
    `Tenant ID: ${result.tenantId}`,
    `Utente: ${result.email} (uid: ${result.userId})`,
    `Password (emulator): ${result.password}`,
    '',
    'Creati:',
    `  terreni: ${result.counts.terreni}`,
    `  trattori: ${result.counts.trattori}`,
    `  attrezzi: ${result.counts.attrezzi}`,
    `  vigneti: ${result.counts.vigneti ?? 0}`,
    `  frutteti: ${result.counts.frutteti ?? 0}`,
    `  prodotti: ${result.counts.prodotti}`,
    `  attività: ${result.counts.attivita}${result.dateRange ? ` (${result.dateRange.from} → ${result.dateRange.to})` : ''}`
  ];
  if (result.counts.movimentiMagazzino != null) {
    lines.push(`  movimenti magazzino: ${result.counts.movimentiMagazzino}`);
  }
  if (result.counts.potatureVigneto != null) {
    lines.push(`  potature vigneto: ${result.counts.potatureVigneto}`);
  }
  if (result.counts.trattamentiVigneto != null) {
    lines.push(`  trattamenti vigneto: ${result.counts.trattamentiVigneto}`);
  }
  if (result.counts.potatureFrutteto != null) {
    lines.push(`  potature frutteto: ${result.counts.potatureFrutteto}`);
  }
  if (result.counts.trattamentiFrutteto != null) {
    lines.push(`  trattamenti frutteto: ${result.counts.trattamentiFrutteto}`);
  }
  if (result.counts.raccolteFrutteto != null) {
    lines.push(`  raccolte frutteto: ${result.counts.raccolteFrutteto}`);
  }
  if (result.counts.prodottiSottoScorta != null) {
    lines.push(`  prodotti sotto scorta: ${result.counts.prodottiSottoScorta}`);
  }
  if (result.counts.personas != null) {
    lines.push(`  personas: ${result.counts.personas} (capo ${result.counts.caposquadra}, operai ${result.counts.operai})`);
  }
  if (result.counts.squadre != null) {
    lines.push(`  squadre: ${result.counts.squadre}, lavori squadra: ${result.counts.lavoriSquadra}, autonomi: ${result.counts.lavoriAutonomi}`);
  }
  if (result.counts.oreValidate != null) {
    lines.push(`  ore manodopera: ${result.counts.oreSegnate} segnate, ${result.counts.oreValidate} validate`);
  }
  if (result.counts.comunicazioniInviate != null) {
    lines.push(
      `  comunicazioni squadra: ${result.counts.comunicazioniInviate} inviate, ${result.counts.comunicazioniConfermate ?? 0} conferme operai`
    );
  }
  if (result.counts.assenzeMalattiaConfermate != null) {
    lines.push(
      `  assenza malattia: ${result.counts.assenzeMalattiaSegnalate ?? 0} segnalate, ${result.counts.assenzeMalattiaConfermate} confermate, ${result.counts.lavoriStandbyAssenza ?? 0} lavori in standby`
    );
  }
  if (result.counts.campagneSeminativo) {
    lines.push(
      `  seminativo: ${result.counts.terreniSeminativo} appezzamenti, ${result.counts.campagneSeminativo} campagne, ${result.counts.semineSeminativo} semine, ${result.counts.attivitaSeminativo} attività, ${result.counts.trattamentiSeminativo} trattamenti/concimazioni, ${result.counts.raccolteSeminativo} mietiture`
    );
  }
  if (result.counts.movimentiCarburante) {
    lines.push(
      `  carburante: ${result.counts.carichiCisterna} carichi cisterna, ${result.counts.pieniMezzo} pieni mezzo`
    );
  }
  if (result.counts.terreniVmInPiano) {
    lines.push(`  vendemmia meccanica: ${result.counts.terreniVmInPiano} terreni clienti in piano 2026`);
  }
  if (result.counts.assenzeTrimestre) {
    lines.push(`  assenze trimestre (oltre la malattia): ${result.counts.assenzeTrimestre}`);
  }
  if (result.counts.campagneOrticole) {
    lines.push(
      `  orticole: ${result.counts.terreniOrticole} terreni, ${result.counts.campagneOrticole} cicli, ${result.counts.impiantiOrticole} impianti, ${result.counts.irrigazioniOrticole} irrigazioni, ${result.counts.raccolteOrticole} raccolte, ${result.counts.trattamentiOrticole} trattamenti`
    );
  }
  if (result.counts.trattamentiHubCompilati != null && (result.counts.trattamentiHubCompilati || result.counts.trattamentiHubDaCompilare)) {
    lines.push(
      `  hub trattamenti: ${result.counts.trattamentiHubCompilati} compilati, ${result.counts.trattamentiHubDaCompilare ?? 0} da compilare`
    );
  }
  if (result.counts.terreniVmZoneEscluse) {
    lines.push(`  vendemmia meccanica: ${result.counts.terreniVmZoneEscluse} terreni con zone escluse`);
  }
  if (result.counts.lavoriRinviati) {
    lines.push(`  lavori rinviati per pioggia: ${result.counts.lavoriRinviati}`);
  }
  if (result.counts.fattureSeed) {
    lines.push(`  fatture simulate: ${result.counts.fattureSeed} (rinnovo a metà: ${result.counts.rinnovoScadeAMeta || '—'})`);
  }
  if (result.counts.notificheSeed) {
    lines.push(`  notifiche seed: ${result.counts.notificheSeed}`);
  }
  if (result.counts.clienti != null) {
    lines.push(
      `  conto terzi: ${result.counts.clienti} clienti, ${result.counts.poderiClienti} poderi, ${result.counts.terreniClienti} terreni clienti`
    );
    lines.push(
      `  tariffe: ${result.counts.tariffe}, preventivi: ${result.counts.preventivi} (${result.counts.preventiviInviati ?? 0} inviati, ${result.counts.preventiviAccettati ?? 0} accettati)`
    );
  }
  lines.push(
    '',
    `Durata: ${(result.durationMs / 1000).toFixed(1)}s`,
    'Manifest: simulator/manifest.json'
  );
  return lines.join('\n');
}

export function formatErrorReport(error, phase) {
  return [
    '=== GFV Farm Simulator — Run fallito ===',
    `Fase: ${phase || 'sconosciuta'}`,
    `Errore: ${error.message}`,
    error.stack ? `\n${error.stack}` : ''
  ].join('\n');
}

export function printReport(text) {
  console.log(text);
}

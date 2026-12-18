/**
 * API pubblica import Piano Colturale Grafico (CAA).
 * @module core/services/pcg-import
 */

export {
  CODICI_COLTURA_DA_IGNORARE,
  SOGLIA_SOVRAPPOSIZIONE,
  AZIONE_NUOVO,
  AZIONE_ABBINA,
  AZIONE_ABBINA_PIU,
  AZIONE_IGNORA,
  AZIONE_CONTROLLA
} from './pcg-constants.js';

export { detectCrs, toWgs84, ringToWgs84 } from './pcg-crs.js';
export {
  parsePianoColturaleFile,
  parseGeoJsonBuffer,
  parseShapefileZip,
  parseArchiveBuffer,
  parseKmlBuffer,
  parseGmlBuffer,
  pickProp,
  normalizePropKey,
  MSG_PDF,
  MSG_NON_RICONOSCIUTO
} from './pcg-parse-geo.js';
export {
  parseElencoParticelle,
  parseParticelleCsv,
  abbinaParticelleAdAppezzamenti,
  normalizeHeaderKey
} from './pcg-parse-particelle.js';
export {
  parseKmlToGeoJson,
  parseGmlToGeoJson,
  setXmlParser,
  resetXmlParser
} from './pcg-parse-xml.js';
export {
  parseColturaCaa,
  isColturaDaIgnorare,
  mapColturaCaaToGfv,
  proponiNomeTerreno
} from './pcg-colture.js';
export {
  areaHa,
  overlapFractionAInsideB,
  findTerreniSovrapposti
} from './pcg-overlap.js';
export {
  buildProposteImport,
  buildPropostaRiga,
  elencoTerrenoIds,
  testoAppezzamentoCopreTerreni
} from './pcg-propose.js';
export {
  trovaIncompletiSenzaTerreno,
  contaRiepilogoProposte,
  testoRiepilogoProposte,
  testoConteggioAbbinati,
  messaggioAppezzamentiSenzaTerreno,
  messaggioSuggerimentoDividiTerreno,
  isAzioneAbbina
} from './pcg-summary.js';
export {
  applyProposteImport,
  buildNuovoTerrenoPayload,
  buildUpdatePayload,
  buildUpdatePayloadFromEsistente,
  contaAzioniSelezionate
} from './pcg-apply.js';
export { loadProj4, loadShpjs, loadXlsx } from './pcg-vendor.js';

import { parsePianoColturaleFile } from './pcg-parse-geo.js';
import {
  parseElencoParticelle,
  abbinaParticelleAdAppezzamenti
} from './pcg-parse-particelle.js';
import { buildProposteImport } from './pcg-propose.js';

/**
 * Flusso completo fino alle proposte (nessun salvataggio).
 * @param {object} args
 * @param {File|Blob|ArrayBuffer} args.pianoFile
 * @param {string} [args.pianoFileName]
 * @param {File|Blob|ArrayBuffer|null} [args.particelleFile]
 * @param {string} [args.particelleFileName]
 * @param {Array<object>} args.terreniGfv
 * @param {Array} [args.colture]
 */
export async function preparaImportPcg({
  pianoFile,
  pianoFileName,
  particelleFile = null,
  particelleFileName,
  terreniGfv = [],
  colture = []
} = {}) {
  const parsed = await parsePianoColturaleFile(pianoFile, {
    fileName: pianoFileName,
    skipEmbeddedParticelle: Boolean(particelleFile)
  });
  let appezzamenti = parsed.appezzamenti;

  let particelle = null;
  if (particelleFile) {
    particelle = await parseElencoParticelle(particelleFile, {
      fileName: particelleFileName
    });
  } else if (Array.isArray(parsed.particelle) && parsed.particelle.length) {
    particelle = parsed.particelle;
  }
  if (particelle) {
    appezzamenti = abbinaParticelleAdAppezzamenti(appezzamenti, particelle);
  }

  const proposte = await buildProposteImport(appezzamenti, terreniGfv, { colture });
  return {
    crs: parsed.crs,
    source: parsed.source,
    appezzamenti,
    proposte
  };
}

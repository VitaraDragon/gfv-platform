/**
 * Registro unico aziendale dei trattamenti (Fase 4).
 * Funzioni pure: uniscono dati già letti, non scrivono e non parlano con Firestore.
 * Trattamenti e concimazioni. Un lavoro collegato a un record non viene ripetuto.
 * @module modules/trattamenti/services/registro-unico
 */

import { PAROLA_DA_COMPILARE, valutaConformitaRecord } from '../../../shared/js/registro-trattamenti-conformita.js';
import { etichettaTerrenoStorico } from '../../../shared/js/terreno-archivio.js';
import { righePerColtura } from '../../../shared/js/registro-trattamenti-etichetta.js';
import { colturaSchedaDaTerreno, colturaSchedaRegistro } from '../../../core/config/registro-trattamenti-specie.js';
import { righeTrattamentoDaMiscela, tipoLavoroSembraConcimazione } from '../../../shared/js/registro-trattamenti.js';
import { allineaQuantitaProdottiLettura } from '../../../shared/js/quantita-come-scarico.js';
import { isLavoroEseguitoPerRegistro, isPadreChiusoSenzaLavoro, indiceMovimentiUscitaPerLavoro } from '../../../shared/js/riga-registro-da-lavoro.js';
import { pulisciNoteDaIdTecnici } from '../../../shared/js/note-agricole.js';
import { eLavoroContoTerzi } from '../../../shared/js/lavoro-conto-terzi.js';

const FONTI_RECORD = Object.freeze(['vigneto', 'frutteto', 'seminativo', 'orticole']);

/**
 * @param {unknown} value
 * @returns {string} yyyy-mm-dd nel fuso locale, oppure stringa vuota
 */
export function dataIsoRegistro(value) {
  if (value == null || value === '') return '';
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : '';
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) return isoDaData(value);
  if (typeof value === 'object' && value && typeof value.toDate === 'function') {
    return dataIsoRegistro(value.toDate());
  }
  if (typeof value === 'object' && value && typeof value.seconds === 'number') {
    return dataIsoRegistro(new Date(value.seconds * 1000));
  }
  return '';
}

function isoDaData(data) {
  const p = (n) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}`;
}

function testo(value) {
  return String(value == null ? '' : value).trim();
}

function nomeTipo(entity) {
  if (!entity) return '';
  return testo(entity.tipoLavoro || entity.tipo);
}

/**
 * Vigneto e Frutteto non salvano `tipoLavoro` sul documento.
 * Senza il lavoro collegato la categoria resta ignota: il fertilizzante si riconosce dal tipo.
 * @param {object|null|undefined} record
 * @returns {boolean}
 */
export function eRecordFertilizzante(record) {
  return testo(record && record.tipoTrattamento).toLowerCase() === 'fertilizzante';
}

/**
 * userId → numero patentino non vuoto. I profili senza numero non entrano.
 * @param {Array<{ id?: string, userId?: string, numeroPatentino?: unknown }>|null|undefined} profili
 * @returns {Record<string, string>}
 */
export function mappaPatentiniDaProfili(profili) {
  const mappa = {};
  (profili || []).forEach((profilo) => {
    if (!profilo) return;
    const userId = testo(profilo.userId || profilo.id);
    const numero = testo(profilo.numeroPatentino);
    if (userId && numero) mappa[userId] = numero;
  });
  return mappa;
}

function chiaveNome(nome) {
  return testo(nome).toLowerCase();
}

/**
 * @param {Record<string, string|null|undefined>|Map<string, string|null>|null|undefined} mappa
 * @param {string} nome
 * @returns {'trattamenti'|'concimazione'|null}
 */
export function categoriaDaMappa(mappa, nome) {
  const key = chiaveNome(nome);
  if (!key || !mappa) return null;
  const raw = mappa instanceof Map ? mappa.get(key) ?? mappa.get(nome) : (mappa[key] ?? mappa[nome]);
  const cod = testo(raw).toLowerCase();
  if (cod === 'trattamenti' || cod === 'concimazione') return cod;
  return null;
}

function indexById(lista) {
  const map = new Map();
  (lista || []).forEach((item) => {
    if (item && item.id != null && item.id !== '') map.set(String(item.id), item);
  });
  return map;
}

function prodottiDi(record) {
  if (!record) return [];
  if (Array.isArray(record.prodotti) && record.prodotti.length) {
    return record.prodotti.filter(Boolean).map((riga) => ({ ...riga }));
  }
  const nome = testo(record.prodotto);
  if (nome) return [{ prodotto: nome }];
  return [];
}

function nomeTerreno(terrenoId, terreniById, fallback) {
  const id = testo(terrenoId);
  const terreno = id ? terreniById.get(id) : null;
  if (terreno) return etichettaTerrenoStorico(terreno, fallback || id);
  return testo(fallback) || id;
}

function nomeMacchina(macchinaId, macchineById) {
  const id = testo(macchinaId);
  if (!id) return '';
  const macchina = macchineById.get(id);
  if (!macchina) return '';
  return testo(macchina.nome || macchina.modello || macchina.targa);
}

function dataControlloSePresente(macchinaId, macchineById) {
  const id = testo(macchinaId);
  if (!id) return '';
  const macchina = macchineById.get(id);
  if (!macchina || macchina.dataControlloFunzionale == null || macchina.dataControlloFunzionale === '') return '';
  return dataIsoRegistro(macchina.dataControlloFunzionale) || testo(macchina.dataControlloFunzionale);
}

/**
 * Trattore e attrezzo come in «Lavorazioni di campo». Il controllo funzionale è quello
 * dell'attrezzo; se manca, quello della macchina principale (irroratrice semovente).
 */
function campiMezzi(macchinaId, attrezzoId, macchineById) {
  const attrezzoNome = nomeMacchina(attrezzoId, macchineById);
  return {
    macchinaId,
    attrezzoId,
    attrezzoNome,
    macchinaNome: [nomeMacchina(macchinaId, macchineById), attrezzoNome].filter(Boolean).join(' + '),
    dataControlloFunzionale: dataControlloSePresente(attrezzoId, macchineById)
      || dataControlloSePresente(macchinaId, macchineById)
  };
}

function numeroOpzionale(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const n = parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function superficieEntita(entity) {
  if (!entity) return null;
  if (entity.completatoTramiteRipresaId) {
    const prima = numeroOpzionale(entity.superficieEseguitaPrimaRipresa);
    if (prima != null && prima > 0) return prima;
  }
  const chiavi = ['superficieTotaleLavorata', 'superficieLavorata', 'superficieHa'];
  for (let i = 0; i < chiavi.length; i += 1) {
    const n = numeroOpzionale(entity[chiavi[i]]);
    if (n != null) return n;
  }
  return null;
}

/**
 * Superficie, note e carenza già presenti sul record o sul lavoro/attività collegato.
 * Non legge l'anagrafe del terreno e non inventa un valore.
 * @param {object|null|undefined} record
 * @param {object|null|undefined} entity
 */
function campiOperativi(record, entity) {
  if (entity && entity.completatoTramiteRipresaId) {
    const prima = numeroOpzionale(entity.superficieEseguitaPrimaRipresa);
    if (prima != null && prima > 0) {
      const dalRecordPadre = prima;
      let giorniPadre = null;
      if (record && record.giorniCarenza != null && record.giorniCarenza !== '') {
        const n = numeroOpzionale(record.giorniCarenza);
        if (n != null && n >= 0) giorniPadre = n;
      }
      const acquaPadre = (chiave) => {
        const n = numeroOpzionale(record && record[chiave]);
        return n != null ? n : numeroOpzionale(entity && entity[chiave]);
      };
      return {
        superficieTrattata: dalRecordPadre,
        note: pulisciNoteDaIdTecnici(testo(record && record.note) || testo(entity && entity.note)),
        prodottiUsatiTesto: testo(entity && entity.prodottiUsatiTesto) || testo(record && record.prodottiUsatiTesto),
        giorniCarenza: giorniPadre,
        giorniCarenzaRecord: giorniPadre,
        acquaEttolitriPerEttaro: acquaPadre('acquaEttolitriPerEttaro'),
        acquaEttolitriTotali: acquaPadre('acquaEttolitriTotali'),
        specieUsata: testo(record && record.specieUsata)
      };
    }
  }
  const dalRecord = record ? numeroOpzionale(record.superficieTrattata) : null;
  let giorni = null;
  if (record && record.giorniCarenza != null && record.giorniCarenza !== '') {
    const n = numeroOpzionale(record.giorniCarenza);
    if (n != null && n >= 0) giorni = n;
  }
  const acqua = (chiave) => {
    const n = numeroOpzionale(record && record[chiave]);
    return n != null ? n : numeroOpzionale(entity && entity[chiave]);
  };
  return {
    superficieTrattata: dalRecord != null ? dalRecord : superficieEntita(entity),
    note: pulisciNoteDaIdTecnici(testo(record && record.note) || testo(entity && entity.note)),
    prodottiUsatiTesto: testo(entity && entity.prodottiUsatiTesto) || testo(record && record.prodottiUsatiTesto),
    giorniCarenza: giorni,
    giorniCarenzaRecord: giorni,
    acquaEttolitriPerEttaro: acqua('acquaEttolitriPerEttaro'),
    acquaEttolitriTotali: acqua('acquaEttolitriTotali'),
    specieUsata: testo(record && record.specieUsata)
  };
}

function giorniDaVociCarenza(voci) {
  const nums = (voci || [])
    .map((voce) => (voce && voce.non_necessario === true ? null : numeroOpzionale(voce && voce.giorni)))
    .filter((n) => n != null && n >= 0);
  return nums.length ? Math.max(...nums) : null;
}

/**
 * Coltura d'etichetta: destinazione/specie dell'impianto, poi terreno.
 * Un vitigno sul terreno (Trebbiano, Sangiovese) vale come vite da vino.
 */
function risolviColturaSchedaRiga(fonte, impianto, record, terreno, campagna) {
  const daModulo = colturaSchedaRegistro({
    modulo: fonte,
    destinazioneUva: impianto && impianto.destinazioneUva,
    specie: impianto && impianto.specie,
    colturaNome: testo(record && (record.colturaNome || record.coltura))
      || testo(campagna && (campagna.colturaNome || campagna.coltura || campagna.nome))
      || testo(impianto && (impianto.colturaNome || impianto.specie))
  });
  if (daModulo) return daModulo;
  const daTerreno = terreno ? colturaSchedaDaTerreno(terreno) : null;
  if (daTerreno) return daTerreno;
  const specie = testo(record && record.specieUsata);
  if (!specie) return '';
  return colturaSchedaDaTerreno({
    coltura: specie,
    colturaCategoria: terreno && terreno.colturaCategoria
  }) || '';
}

function colturaEtichettaPerCarenza(prodotto, riga) {
  const daRif = testo(prodotto && prodotto.riferimentoRiga && prodotto.riferimentoRiga.colturaScheda);
  if (daRif) return daRif;
  const daRiga = testo(riga && riga.colturaScheda);
  if (daRiga) return daRiga;
  const specie = testo((prodotto && prodotto.specieUsata) || (riga && riga.specieUsata));
  if (!specie) return '';
  return colturaSchedaDaTerreno({ coltura: specie }) || '';
}

function carenzaDaScheda(prodotto, riga, legami) {
  if (!legami || typeof legami.schedaPerRiga !== 'function') return null;
  const scheda = legami.schedaPerRiga(prodotto);
  if (!scheda) return null;
  const coltura = colturaEtichettaPerCarenza(prodotto, riga);
  let righe = righePerColtura(scheda, coltura, legami.vocabolario);
  if (!righe.length) return null;
  const avversita = testo(prodotto && prodotto.avversita);
  if (avversita) {
    const filtrate = righe.filter((item) => testo(item && item.avversita).toLowerCase() === avversita.toLowerCase()
      || testo(item && item.avversita).toLowerCase().includes(avversita.toLowerCase())
      || avversita.toLowerCase().includes(testo(item && item.avversita).toLowerCase()));
    if (filtrate.length) righe = filtrate;
  }
  const giorni = [];
  righe.forEach((item) => {
    const n = giorniDaVociCarenza(item && item.carenza);
    if (n != null) giorni.push(n);
  });
  return giorni.length ? Math.max(...giorni) : null;
}

function carenzaProdotto(prodotto, riga, legami) {
  if (!prodotto) return null;
  const daRiga = numeroOpzionale(
    prodotto.giorniCarenzaConfermata != null && prodotto.giorniCarenzaConfermata !== ''
      ? prodotto.giorniCarenzaConfermata
      : prodotto.giorniCarenza
  );
  if (daRiga != null && daRiga >= 0) return daRiga;
  const daScheda = carenzaDaScheda(prodotto, riga, legami);
  if (daScheda != null) return daScheda;
  const daAnag = numeroOpzionale(
    prodotto.giorniCarenzaAnagrafica != null
      ? prodotto.giorniCarenzaAnagrafica
      : (prodotto.anagrafica && prodotto.anagrafica.giorniCarenza)
  );
  return daAnag != null && daAnag >= 0 ? daAnag : null;
}

function carenzaPiuLungaProdotti(prodotti, riga, legami) {
  const giorni = (prodotti || []).map((prodotto) => carenzaProdotto(prodotto, riga, legami)).filter((n) => n != null);
  return giorni.length ? Math.max(...giorni) : null;
}

function fineCarenzaDa(dataIso, giorni) {
  if (!dataIso || giorni == null || giorni === '') return '';
  const n = numeroOpzionale(giorni);
  if (n == null || n < 0) return '';
  const match = String(dataIso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '';
  const data = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  data.setDate(data.getDate() + n);
  return isoDaData(data);
}

function nomeLavoroDa(lavoro, attivita, fonte, entity) {
  if (lavoro && testo(lavoro.nome)) return testo(lavoro.nome);
  if (fonte === 'lavoro' && entity && testo(entity.nome)) return testo(entity.nome);
  if (attivita && testo(attivita.nome)) return testo(attivita.nome);
  return '';
}

function campiFase3(record, extra) {
  const fase3 = {};
  const metti = (chiave, valore) => {
    const pulito = testo(valore);
    if (pulito) fase3[chiave] = pulito;
  };
  if (record) {
    metti('patentinoOperatore', record.patentinoOperatore);
    metti('oraTrattamento', record.oraTrattamento);
    metti('parcella', record.parcella);
    metti('codiceColturaEppo', record.codiceColturaEppo);
    metti('stadioFenologicoBbch', record.stadioFenologicoBbch);
  }
  metti('dataControlloFunzionale', extra && extra.dataControlloFunzionale);
  metti('numeroPatentino', extra && extra.numeroPatentino);
  return fase3;
}

function colturaImpianto(fonte, impianto, record) {
  const specie = testo(record && record.specieUsata);
  if (specie) return specie;
  if (fonte === 'vigneto') return testo(impianto && (impianto.varieta || impianto.nome)) || 'Vigneto';
  if (fonte === 'frutteto') {
    const specieImpianto = testo(impianto && impianto.specie);
    const varieta = testo(impianto && impianto.varieta);
    const unito = [specieImpianto, varieta].filter(Boolean).join(' ');
    return unito || testo(impianto && impianto.nome) || 'Frutteto';
  }
  return '';
}

function colturaCampo(record, campagneById) {
  const specie = testo(record && record.specieUsata);
  if (specie) return specie;
  const campagna = record && record.campagnaId ? campagneById.get(String(record.campagnaId)) : null;
  return testo(campagna && (campagna.colturaNome || campagna.coltura || campagna.nome));
}

/**
 * @param {object} input
 * @returns {object[]}
 */
export function aggregaRegistroUnico(input = {}) {
  const dati = input || {};
  const lavori = Array.isArray(dati.lavori) ? dati.lavori : [];
  const attivita = Array.isArray(dati.attivita) ? dati.attivita : [];
  const lavoriById = indexById(lavori);
  const attivitaById = indexById(attivita);
  const terreniById = indexById(dati.terreni);
  const macchineById = indexById(dati.macchine);
  const personeById = indexById(dati.persone);
  const campagneById = indexById([].concat(dati.campagneSeminativo || [], dati.campagneOrticole || []));
  const patentini = dati.patentiniPerUtente || {};
  const legami = dati.legami || null;
  const cat = (nome) => categoriaDaMappa(dati.categoriaPerNomeTipo, nome);
  const movimentiByLavoroId = indiceMovimentiUscitaPerLavoro(dati.movimenti, dati.prodotti);

  const righe = [];
  const chiavi = new Set();
  let progressivo = 0;

  function rivendica(chiave) {
    if (!chiave || chiavi.has(chiave)) return false;
    chiavi.add(chiave);
    return true;
  }

  function lavoroAnnullato(lavoro) {
    return String((lavoro && lavoro.stato) || '').trim().toLowerCase() === 'annullato';
  }

  function esclusoDalRegistroAziendale(entity, lavoroCollegato) {
    if (lavoroCollegato && lavoroAnnullato(lavoroCollegato)) return true;
    if (lavoroCollegato && isPadreChiusoSenzaLavoro(lavoroCollegato, {
      movimenti: movimentiByLavoroId.get(String(lavoroCollegato.id)) || []
    })) return true;
    if (eLavoroContoTerzi(lavoroCollegato || entity, dati.terreni)) return true;
    const terrenoId = (lavoroCollegato && lavoroCollegato.terrenoId) || (entity && entity.terrenoId);
    const terreno = terrenoId ? terreniById.get(String(terrenoId)) : null;
    if (terreno && terreno.clienteId && String(terreno.clienteId).trim()) return true;
    if (entity && entity.clienteId && String(entity.clienteId).trim()) return true;
    return false;
  }

  function tipoRigaDa(record, nome, categoria) {
    if (eRecordFertilizzante(record)) return 'concimazione';
    if (categoria === 'concimazione') return 'concimazione';
    if (categoria === 'trattamenti') return 'trattamento';
    if (tipoLavoroSembraConcimazione(nome)) return 'concimazione';
    return 'trattamento';
  }

  function aggiungiRecord(fonte, record, impianto) {
    if (!record) return;
    const lavoro = record.lavoroId ? lavoriById.get(String(record.lavoroId)) : null;
    const att = record.attivitaId ? attivitaById.get(String(record.attivitaId)) : null;
    if (esclusoDalRegistroAziendale(record, lavoro || att)) return;
    const nome = nomeTipo(lavoro) || nomeTipo(att) || nomeTipo(record);
    const categoria = nome ? cat(nome) : null;
    const tipoRiga = tipoRigaDa(record, nome, categoria);

    const chiave = record.lavoroId
      ? `lavoro:${record.lavoroId}`
      : (record.attivitaId ? `attivita:${record.attivitaId}` : `${fonte}:${record.id || ('n' + (progressivo += 1))}`);
    if (!rivendica(chiave)) return;

    const terrenoId = testo(
      (impianto && impianto.terrenoId) || record.terrenoId || (lavoro && lavoro.terrenoId) || (att && att.terrenoId)
    );
    const recordId = testo(record.id);
    const impiantoId = testo(
      (impianto && impianto.id) || record.vignetoId || record.fruttetoId || record.impiantoId
    );
    const campagnaId = testo(record.campagnaId);
    const terreno = terrenoId ? terreniById.get(terrenoId) : null;
    const campagna = record.campagnaId ? campagneById.get(String(record.campagnaId)) : null;
    const mezzi = campiMezzi(
      testo(record.macchinaId || (lavoro && lavoro.macchinaId) || (att && att.macchinaId)),
      testo(record.attrezzoId || (lavoro && lavoro.attrezzoId) || (att && att.attrezzoId)),
      macchineById
    );
    const coltura = FONTI_RECORD.includes(fonte) && (fonte === 'vigneto' || fonte === 'frutteto')
      ? colturaImpianto(fonte, impianto, record)
      : (colturaCampo(record, campagneById) || (fonte === 'seminativo' ? 'Seminativo' : fonte === 'orticole' ? 'Orticole' : ''));
    const personaId = testo(
      (lavoro && (lavoro.operaioId || lavoro.operatoreMacchinaId || lavoro.caposquadraId))
      || (att && (att.operaioId || att.userId))
    );
    const persona = personaId ? personeById.get(personaId) : null;
    const numeroPatentino = !testo(record.patentinoOperatore) && personaId
      ? testo(patentini[personaId] || patentini[String(personaId)])
      : '';

    righe.push(rigaNormalizzata({
      id: chiave,
      fonte,
      haRecord: true,
      recordId: recordId || null,
      impiantoId,
      campagnaId,
      coltura,
      terrenoId,
      terrenoNome: nomeTerreno(terrenoId, terreniById, record.terrenoNome || (att && att.terrenoNome) || (impianto && impianto.terrenoNome)),
      data: dataIsoRegistro(record.data || record.dataTrattamento || (lavoro && lavoro.dataInizio) || (att && att.data)),
      operatore: testo(record.operatore) || testo(persona && (persona.nome || persona.displayName)),
      macchinaId: mezzi.macchinaId,
      macchinaNome: mezzi.macchinaNome,
      attrezzoId: mezzi.attrezzoId,
      attrezzoNome: mezzi.attrezzoNome,
      lavoroId: record.lavoroId ? String(record.lavoroId) : null,
      attivitaId: record.attivitaId ? String(record.attivitaId) : null,
      tipoLavoro: nome,
      tipoRiga,
      lavoroNome: nomeLavoroDa(lavoro, att, fonte, record),
      prodotti: allineaQuantitaProdottiLettura(prodottiDi(record), {
        lavoro: lavoro || att,
        terreno,
        movimenti: (lavoro && movimentiByLavoroId.get(String(lavoro.id)))
          || (att && movimentiByLavoroId.get(String(att.id)))
          || [],
        superficieHa: superficiePerMiscela(lavoro || att || record, terreno)
      }),
      colturaScheda: risolviColturaSchedaRiga(fonte, impianto, record, terreno, campagna),
      ...campiOperativi(record, lavoro || att),
      fase3: campiFase3(record, {
        dataControlloFunzionale: mezzi.dataControlloFunzionale,
        numeroPatentino
      })
    }, legami));
  }

  (dati.recordVigneto || []).forEach((item) => {
    if (!item) return;
    const record = item.trattamento || item.record || item;
    const impianto = item.impianto || item.vigneto || null;
    aggiungiRecord('vigneto', record, impianto);
  });
  (dati.recordFrutteto || []).forEach((item) => {
    if (!item) return;
    const record = item.trattamento || item.record || item;
    const impianto = item.impianto || item.frutteto || null;
    aggiungiRecord('frutteto', record, impianto);
  });
  (dati.recordSeminativo || []).forEach((record) => aggiungiRecord('seminativo', record, null));
  (dati.recordOrticole || []).forEach((record) => aggiungiRecord('orticole', record, null));

  lavori.forEach((lavoro) => {
    if (!lavoro || !isLavoroEseguitoPerRegistro(lavoro, {
      movimenti: movimentiByLavoroId.get(String(lavoro.id)) || []
    })) return;
    if (esclusoDalRegistroAziendale(lavoro, lavoro)) return;
    const categoria = cat(nomeTipo(lavoro));
    if (categoria !== 'trattamenti' && categoria !== 'concimazione') return;
    const chiave = `lavoro:${lavoro.id}`;
    if (!rivendica(chiave)) return;
    const riga = rigaSenzaRecord('lavoro', lavoro, { terreniById, macchineById, personeById, patentini, campagneById, legami, movimentiByLavoroId });
    riga.tipoRiga = categoria === 'concimazione' ? 'concimazione' : 'trattamento';
    righe.push(riga);
  });

  attivita.forEach((att) => {
    if (!att || att.lavoroId) return;
    if (esclusoDalRegistroAziendale(att, null)) return;
    const categoria = cat(nomeTipo(att));
    if (categoria !== 'trattamenti' && categoria !== 'concimazione') return;
    const chiave = `attivita:${att.id}`;
    if (!rivendica(chiave)) return;
    const riga = rigaSenzaRecord('attivita', att, { terreniById, macchineById, personeById, patentini, campagneById, legami, movimentiByLavoroId });
    riga.tipoRiga = categoria === 'concimazione' ? 'concimazione' : 'trattamento';
    righe.push(riga);
  });

  righe.sort((a, b) => String(b.data).localeCompare(String(a.data)) || String(a.coltura).localeCompare(String(b.coltura), 'it'));
  return righe;
}

function superficiePerMiscela(entity, terreno) {
  const daEntity = superficieEntita(entity);
  if (daEntity != null) return daEntity;
  const ha = terreno && terreno.superficie != null ? numeroOpzionale(terreno.superficie) : null;
  return ha != null && ha > 0 ? ha : null;
}

/**
 * Diario e lavori senza record coltura: stessa lettura della miscela salvata.
 * Con almeno un prodotto la riga risulta compilata.
 */
function prodottiEAcquaDaMiscela(entity, superficie) {
  const miscela = entity && entity.miscelaPrevista;
  const prodottiMiscela = miscela && Array.isArray(miscela.prodotti) ? miscela.prodotti.filter(Boolean) : [];
  if (!prodottiMiscela.length) {
    return { prodotti: [], haRecord: false, acquaEttolitriPerEttaro: null, acquaEttolitriTotali: null };
  }
  const daMiscela = righeTrattamentoDaMiscela(miscela, superficie);
  return {
    prodotti: daMiscela.prodotti || [],
    haRecord: (daMiscela.prodotti || []).length > 0,
    acquaEttolitriPerEttaro: daMiscela.acquaEttolitriPerEttaro,
    acquaEttolitriTotali: daMiscela.acquaEttolitriTotali
  };
}

function nomePersonaRegistro(persona) {
  if (!persona) return '';
  const nome = `${persona.nome || ''} ${persona.cognome || ''}`.trim();
  return nome || testo(persona.displayName) || testo(persona.email);
}

function rigaSenzaRecord(fonte, entity, ctx) {
  const mezzi = campiMezzi(testo(entity.macchinaId), testo(entity.attrezzoId), ctx.macchineById);
  const terrenoId = testo(entity.terrenoId);
  const terreno = terrenoId ? ctx.terreniById.get(terrenoId) : null;
  const primoOperaioLista = Array.isArray(entity.operaiIds) ? entity.operaiIds.find(Boolean) : '';
  const personaId = fonte === 'attivita'
    ? testo(
      entity.operatoreId || entity.operaioId || entity.operatoreMacchinaId || entity.caposquadraId
      || entity.userId || entity.creatoDa || primoOperaioLista
    )
    : testo(
      entity.operaioId || entity.operatoreMacchinaId || entity.caposquadraId || entity.userId || primoOperaioLista
    );
  const persona = personaId ? ctx.personeById.get(personaId) : null;
  const data = dataIsoRegistro(entity.dataInizio || entity.data);
  const operativi = campiOperativi(null, entity);
  const daMiscela = prodottiEAcquaDaMiscela(entity, superficiePerMiscela(entity, terreno));
  if (operativi.superficieTrattata == null) {
    operativi.superficieTrattata = superficiePerMiscela(entity, terreno);
  }
  if (operativi.acquaEttolitriPerEttaro == null && daMiscela.acquaEttolitriPerEttaro != null) {
    operativi.acquaEttolitriPerEttaro = daMiscela.acquaEttolitriPerEttaro;
  }
  if (operativi.acquaEttolitriTotali == null && daMiscela.acquaEttolitriTotali != null) {
    operativi.acquaEttolitriTotali = daMiscela.acquaEttolitriTotali;
  }
  const colturaScheda = risolviColturaSchedaRiga(
    fonte === 'lavoro' || fonte === 'attivita' ? '' : fonte,
    null,
    entity,
    terreno,
    entity.campagnaId ? ctx.campagneById.get(String(entity.campagnaId)) : null
  );
  return rigaNormalizzata({
    id: `${fonte}:${entity.id}`,
    fonte,
    haRecord: daMiscela.haRecord,
    recordId: null,
    impiantoId: '',
    campagnaId: testo(entity.campagnaId),
    coltura: testo(entity.coltura)
      || colturaCampo({ campagnaId: entity.campagnaId, terrenoId, data }, ctx.campagneById)
      || testo(terreno && terreno.coltura)
      || (terreno ? (colturaSchedaDaTerreno(terreno) || '') : ''),
    terrenoId,
    terrenoNome: nomeTerreno(terrenoId, ctx.terreniById, entity.terrenoNome),
    data,
    operatore: testo(entity.operatore)
      || (fonte === 'attivita' ? nomePersonaRegistro(persona) : '')
      || testo(persona && (persona.nome || persona.displayName)),
    macchinaId: mezzi.macchinaId,
    macchinaNome: mezzi.macchinaNome,
    attrezzoId: mezzi.attrezzoId,
    attrezzoNome: mezzi.attrezzoNome,
    lavoroId: fonte === 'lavoro' && entity.id ? String(entity.id) : (entity.lavoroId ? String(entity.lavoroId) : null),
    attivitaId: fonte === 'attivita' && entity.id ? String(entity.id) : null,
    tipoLavoro: nomeTipo(entity),
    lavoroNome: nomeLavoroDa(fonte === 'lavoro' ? entity : null, fonte === 'attivita' ? entity : null, fonte, entity),
    prodotti: allineaQuantitaProdottiLettura(daMiscela.prodotti, {
      lavoro: entity,
      terreno,
      movimenti: ctx.movimentiByLavoroId && entity.id
        ? (ctx.movimentiByLavoroId.get(String(entity.id)) || [])
        : [],
      superficieHa: superficiePerMiscela(entity, terreno)
    }),
    colturaScheda,
    specieUsata: testo(entity.specieUsata) || colturaScheda,
    ...operativi,
    fase3: campiFase3(fonte === 'attivita' ? { oraTrattamento: testo(entity.orarioInizio) } : null, {
      dataControlloFunzionale: mezzi.dataControlloFunzionale,
      numeroPatentino: personaId ? testo(ctx.patentini[personaId] || ctx.patentini[String(personaId)]) : ''
    })
  }, ctx.legami);
}

function rigaDiarioOLavoroDaCompilare(riga) {
  if (!riga) return false;
  if (riga.fonte !== 'attivita' && riga.fonte !== 'lavoro') return false;
  if (riga.haRecord === true) return false;
  const prodotti = Array.isArray(riga.prodotti) ? riga.prodotti.filter(Boolean) : [];
  return prodotti.length === 0;
}

function conformitaRiga(riga, legami) {
  if (rigaDiarioOLavoroDaCompilare(riga)) {
    return {
      colore: 'grigio',
      motivi: [{ codice: 'da_compilare', colore: 'grigio', campo: null, testo: PAROLA_DA_COMPILARE }]
    };
  }
  return valutaConformitaRecord({
    trattamento: {
      data: riga.data,
      terrenoId: riga.terrenoId,
      specieUsata: riga.specieUsata || riga.colturaScheda,
      acquaEttolitriPerEttaro: riga.acquaEttolitriPerEttaro
    },
    righe: riga.prodotti || [],
    legami: legami || null
  });
}

/**
 * Ricalcola la conformità con le schede etichetta già caricate (legami di legamiScheda).
 * Non modifica le righe ricevute.
 * @param {object[]} righe
 * @param {object|null} legami
 * @returns {object[]}
 */
export function ricalcolaConformitaRegistro(righe, legami) {
  return (righe || []).map((riga) => {
    if (!riga) return riga;
    const giorni = riga.giorniCarenzaRecord != null
      ? riga.giorniCarenzaRecord
      : carenzaPiuLungaProdotti(riga.prodotti, riga, legami);
    return {
      ...riga,
      giorniCarenza: giorni,
      fineCarenza: fineCarenzaDa(riga.data, giorni),
      conformita: conformitaRiga(riga, legami)
    };
  });
}

function rigaNormalizzata(bozza, legami) {
  const prodotti = bozza.prodotti || [];
  const giorniRecord = bozza.giorniCarenzaRecord == null ? null : bozza.giorniCarenzaRecord;
  const giorni = giorniRecord != null ? giorniRecord : carenzaPiuLungaProdotti(prodotti, bozza, legami);
  const conformita = conformitaRiga({ ...bozza, prodotti }, legami);
  return {
    id: bozza.id,
    fonte: bozza.fonte,
    haRecord: bozza.haRecord === true,
    recordId: bozza.recordId || null,
    impiantoId: bozza.impiantoId || '',
    campagnaId: bozza.campagnaId || '',
    coltura: bozza.coltura || '',
    terrenoId: bozza.terrenoId || '',
    terrenoNome: bozza.terrenoNome || '',
    data: bozza.data || '',
    operatore: bozza.operatore || '',
    macchinaId: bozza.macchinaId || '',
    macchinaNome: bozza.macchinaNome || '',
    attrezzoId: bozza.attrezzoId || '',
    attrezzoNome: bozza.attrezzoNome || '',
    lavoroId: bozza.lavoroId || null,
    attivitaId: bozza.attivitaId || null,
    tipoLavoro: bozza.tipoLavoro || '',
    tipoRiga: bozza.tipoRiga || 'trattamento',
    lavoroNome: bozza.lavoroNome || '',
    prodotti,
    superficieTrattata: bozza.superficieTrattata == null ? null : bozza.superficieTrattata,
    note: bozza.note || '',
    prodottiUsatiTesto: bozza.prodottiUsatiTesto || '',
    giorniCarenzaRecord: giorniRecord,
    giorniCarenza: giorni,
    fineCarenza: fineCarenzaDa(bozza.data, giorni),
    acquaEttolitriPerEttaro: bozza.acquaEttolitriPerEttaro == null ? null : bozza.acquaEttolitriPerEttaro,
    acquaEttolitriTotali: bozza.acquaEttolitriTotali == null ? null : bozza.acquaEttolitriTotali,
    specieUsata: bozza.specieUsata || '',
    colturaScheda: bozza.colturaScheda || '',
    fase3: bozza.fase3 || {},
    conformita
  };
}

/**
 * @param {object[]} righe
 * @param {{ coltura?: string, terrenoId?: string, dal?: string, al?: string, tipoRiga?: string }} [filtro]
 * @returns {object[]}
 */
export function filtraRegistroUnico(righe, filtro = {}) {
  const f = filtro || {};
  const coltura = testo(f.coltura);
  const terrenoId = testo(f.terrenoId);
  const dal = testo(f.dal);
  const al = testo(f.al);
  const tipoRiga = testo(f.tipoRiga).toLowerCase();
  return (righe || []).filter((riga) => {
    if (!riga) return false;
    if (coltura === '__nessuna__') {
      if (testo(riga.coltura)) return false;
    } else if (coltura && testo(riga.coltura) !== coltura) return false;
    if (terrenoId && testo(riga.terrenoId) !== terrenoId) return false;
    if (dal && (!riga.data || riga.data < dal)) return false;
    if (al && (!riga.data || riga.data > al)) return false;
    if (tipoRiga === 'trattamenti' || tipoRiga === 'trattamento') {
      if (testo(riga.tipoRiga) === 'concimazione') return false;
    } else if (tipoRiga === 'concimazioni' || tipoRiga === 'concimazione') {
      if (testo(riga.tipoRiga) !== 'concimazione') return false;
    }
    return true;
  });
}

/**
 * @param {object[]} righe
 * @returns {{ totale: number, conScheda: number, senzaScheda: number, colture: number }}
 */
export function kpiRegistroUnico(righe) {
  const lista = righe || [];
  const colture = new Set(lista.map((riga) => testo(riga.coltura)).filter(Boolean));
  const conScheda = lista.filter((riga) => riga && riga.haRecord).length;
  return {
    totale: lista.length,
    conScheda,
    senzaScheda: lista.length - conScheda,
    colture: colture.size
  };
}

/**
 * @param {object[]} righe
 * @returns {{ colture: string[], terreni: Array<{ id: string, nome: string }>, haSenzaColtura: boolean }}
 */
export function opzioniFiltroRegistro(righe) {
  const colture = new Set();
  const terreni = new Map();
  let haSenzaColtura = false;
  (righe || []).forEach((riga) => {
    if (!riga) return;
    const nome = testo(riga.coltura);
    if (nome) colture.add(nome);
    else haSenzaColtura = true;
    const id = testo(riga.terrenoId);
    if (id && !terreni.has(id)) terreni.set(id, testo(riga.terrenoNome) || id);
  });
  return {
    colture: Array.from(colture).sort((a, b) => a.localeCompare(b, 'it')),
    terreni: Array.from(terreni, ([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'it')),
    haSenzaColtura
  };
}

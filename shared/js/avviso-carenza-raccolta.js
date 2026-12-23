/**
 * Box giallo di carenza su vendemmia, raccolta, pianificazione e diario.
 * Non chiede conferma e non blocca il salvataggio.
 * @module shared/js/avviso-carenza-raccolta
 */

import { caricaPacchettoPerRighe, dataGiorno, legamiScheda } from './registro-trattamenti-conformita.js';
import { allineaTrattamentiAiLavori, lavoroEseguitoPerCarenza } from './registro-trattamenti-passaggi.js';
import {
  avvisoCarenzaRaccolta,
  htmlAvvisoCarenza,
  tipoLavoroRaccolta,
  verboRaccolta
} from './semaforo-etichetta-pianificazione.js';
import { isModuloTrattamentiAttivoAsync } from './modulo-trattamenti-gate.js';

function nascondiBoxModuloSpento(box) {
  if (!box) return;
  box.hidden = true;
  box.textContent = '';
}

function stileBox(box) {
  box.style.background = '#fff3cd';
  box.style.color = '#664d03';
  box.style.padding = '8px 10px';
  box.style.borderRadius = '6px';
  box.style.marginTop = '8px';
  box.style.fontSize = '14px';
}

export function scriviBoxCarenza(box, esito) {
  if (!box) return;
  const html = htmlAvvisoCarenza(esito);
  if (!html) {
    box.hidden = true;
    box.textContent = '';
    return;
  }
  stileBox(box);
  box.hidden = false;
  box.innerHTML = html;
}

function prodottoRiga(riga) {
  if (!riga) return null;
  const nome = String(riga.prodotto || riga.nome || '').trim();
  if (!nome && !riga.prodottoId) return null;
  const rif = riga.riferimentoRiga && typeof riga.riferimentoRiga === 'object' ? riga.riferimentoRiga : null;
  const numero = String(riga.numeroRegistrazioneLetto || (rif && rif.numeroRegistrazione) || '').trim();
  const out = {
    prodottoId: riga.prodottoId || null,
    prodotto: nome,
    dosaggio: riga.dosaggio != null ? riga.dosaggio : riga.dosePerEttaro,
    unitaDosaggio: riga.unitaDosaggio || riga.unita || null,
    avversita: String(riga.avversita || riga.avversitaPianificata || '').trim()
  };
  if (numero) out.numeroRegistrazioneLetto = numero;
  if (rif) out.riferimentoRiga = rif;
  if (riga.avversitaPianificata) out.avversitaPianificata = riga.avversitaPianificata;
  return out;
}

function normalizzaTrattamento(trattamento, extra = {}) {
  if (!trattamento) return null;
  const prodotti = Array.isArray(trattamento.prodotti) && trattamento.prodotti.length
    ? trattamento.prodotti.map(prodottoRiga).filter(Boolean)
    : [prodottoRiga({
      prodotto: trattamento.prodotto,
      prodottoId: trattamento.prodottoId,
      dosaggio: trattamento.dosaggio,
      avversita: trattamento.avversita,
      avversitaPianificata: trattamento.avversitaPianificata,
      numeroRegistrazioneLetto: trattamento.numeroRegistrazioneLetto,
      riferimentoRiga: trattamento.riferimentoRiga
    })].filter(Boolean);
  if (!prodotti.length) return null;
  return {
    id: trattamento.id || null,
    data: trattamento.data,
    lavoroId: trattamento.lavoroId || null,
    terrenoId: trattamento.terrenoId || extra.terrenoId || null,
    campagnaId: trattamento.campagnaId || extra.campagnaId || null,
    vignetoId: trattamento.vignetoId || extra.vignetoId || null,
    fruttetoId: trattamento.fruttetoId || extra.fruttetoId || null,
    prodotti
  };
}

function stessoContesto(trattamento, filtro) {
  if (filtro.campagnaId && trattamento.campagnaId && String(trattamento.campagnaId) === String(filtro.campagnaId)) return true;
  if (filtro.terrenoId && trattamento.terrenoId && String(trattamento.terrenoId) === String(filtro.terrenoId)) return true;
  return false;
}

/**
 * Data contro cui misurare la carenza.
 * Vale la data del lavoro. Se il lavoro è già eseguito e ha una data di chiusura, vale quella.
 * Senza chiusura non si indovina un giorno.
 */
export function dataRaccoltaPerCarenza(lavoro, dataInizio) {
  if (lavoroEseguitoPerCarenza(lavoro)) {
    if (dataGiorno(lavoro.completatoIl)) return lavoro.completatoIl;
    if (dataGiorno(lavoro.approvatoIl)) return lavoro.approvatoIl;
  }
  if (dataGiorno(dataInizio)) return dataInizio;
  if (lavoro && dataGiorno(lavoro.dataInizio)) return lavoro.dataInizio;
  if (lavoro && dataGiorno(lavoro.data)) return lavoro.data;
  return dataInizio || '';
}

function numeroProdotto(riga) {
  if (!riga) return '';
  const rif = riga.riferimentoRiga && typeof riga.riferimentoRiga === 'object' ? riga.riferimentoRiga : null;
  return String(riga.numeroRegistrazioneLetto || (rif && rif.numeroRegistrazione) || '').trim();
}

function nomeProdottoRiga(riga) {
  return String((riga && (riga.prodotto || riga.nome)) || '').trim().toLowerCase();
}

function copiaAvversitaMancante(riga, daMiscela) {
  if (!riga || String(riga.avversita || '').trim()) return;
  const numero = numeroProdotto(riga);
  const nome = nomeProdottoRiga(riga);
  const gemella = (daMiscela || []).find((prodotto) => {
    const numeroGemello = numeroProdotto(prodotto);
    if (numero && numeroGemello && numero === numeroGemello) return true;
    const nomeGemello = nomeProdottoRiga(prodotto);
    return !!(nome && nomeGemello && nome === nomeGemello);
  });
  const avversita = String((gemella && (gemella.avversita || gemella.avversitaPianificata)) || '').trim();
  if (!avversita) return;
  riga.avversita = avversita;
  riga.avversitaPianificata = avversita;
}

/**
 * Un trattamento eseguito da Gestione lavori può non avere la scheda,
 * o averla senza il numero letto in pianificazione. I prodotti stanno sulla miscela del lavoro.
 * Vale per seminativo, orticole, frutteto e vigneto. I pianificati non entrano.
 * Un lavoro il cui nome non contiene «trattamento» (es. Anticrittogamico) entra solo se la miscela ha un numero di registrazione.
 */
async function integraTrattamentiEseguitiDaLavori(out, filtro) {
  const terrenoId = filtro.terrenoId ? String(filtro.terrenoId) : '';
  if (!terrenoId) return;
  let lavori = [];
  try {
    const { getLavoriByTerreno } = await import('../../core/services/lavori-service.js');
    lavori = await getLavoriByTerreno(terrenoId) || [];
  } catch (e) {
    return;
  }
  const { tipoLavoroETrattamento } = await import('./registro-trattamenti-lavoro.js');
  const { righeTrattamentoDaMiscela } = await import('./registro-trattamenti.js');
  const perLavoro = new Map();
  (out || []).forEach((voce) => {
    const id = voce && voce.lavoroId ? String(voce.lavoroId) : '';
    if (id && !perLavoro.has(id)) perLavoro.set(id, voce);
  });
  lavori.forEach((lavoro) => {
    if (!lavoro || !lavoroEseguitoPerCarenza(lavoro)) return;
    if (tipoLavoroRaccolta(lavoro.tipoLavoro).eRaccolta) return;
    if (String(lavoro.terrenoId || '') !== terrenoId) return;
    const id = String(lavoro.id || '');
    if (!id) return;
    const da = righeTrattamentoDaMiscela(lavoro.miscelaPrevista, null);
    const haNumero = da.prodotti.some((prodotto) => numeroProdotto(prodotto));
    if (!tipoLavoroETrattamento(lavoro.tipoLavoro) && !haNumero) return;
    if (!da.prodotti.length) return;
    const esistente = perLavoro.get(id);
    if (esistente) {
      const senzaNumero = !(esistente.prodotti || []).some((prodotto) => numeroProdotto(prodotto));
      if (senzaNumero && haNumero) {
        const prodotti = da.prodotti.map(prodottoRiga).filter(Boolean);
        if (prodotti.length) {
          esistente.prodotti = prodotti;
          if (!dataGiorno(esistente.data)) esistente.data = lavoro.dataInizio || lavoro.data;
        }
      } else {
        (esistente.prodotti || []).forEach((riga) => copiaAvversitaMancante(riga, da.prodotti));
      }
      return;
    }
    const voce = normalizzaTrattamento({
      id: 'lavoro:' + id,
      lavoroId: id,
      data: lavoro.dataInizio || lavoro.data,
      stato: lavoro.stato,
      terrenoId: lavoro.terrenoId,
      prodotti: da.prodotti
    }, { terrenoId });
    if (!voce) return;
    out.push(voce);
    perLavoro.set(id, voce);
  });
}

/**
 * Schede del terreno, con le righe prodotto. Stessi moduli di contestoRegistroTerreno.
 */
export async function caricaTrattamentiPerCarenza(filtro = {}) {
  const out = [];
  const spingi = (lista, extra) => {
    (lista || []).forEach((trattamento) => {
      const voce = normalizzaTrattamento(trattamento, extra);
      if (!voce) return;
      if ((filtro.terrenoId || filtro.campagnaId) && !filtro.vignetoId && !filtro.fruttetoId) {
        if (!stessoContesto(voce, filtro)) return;
      }
      out.push(voce);
    });
  };
  if (filtro.vignetoId) {
    try {
      const { getTrattamenti } = await import('../../modules/vigneto/services/trattamenti-vigneto-service.js');
      spingi(await getTrattamenti(filtro.vignetoId), { vignetoId: filtro.vignetoId, terrenoId: filtro.terrenoId });
    } catch (e) { /* modulo assente */ }
    await integraTrattamentiEseguitiDaLavori(out, filtro);
    return out;
  }
  if (filtro.fruttetoId) {
    try {
      const { getTrattamenti } = await import('../../modules/frutteto/services/trattamenti-frutteto-service.js');
      spingi(await getTrattamenti(filtro.fruttetoId), { fruttetoId: filtro.fruttetoId, terrenoId: filtro.terrenoId });
    } catch (e) { /* modulo assente */ }
    await integraTrattamentiEseguitiDaLavori(out, filtro);
    return out;
  }
  const terrenoId = filtro.terrenoId ? String(filtro.terrenoId) : '';
  if (!terrenoId && !filtro.campagnaId) return out;
  try {
    const { getAllVigneti } = await import('../../modules/vigneto/services/vigneti-service.js');
    const { getTrattamenti } = await import('../../modules/vigneto/services/trattamenti-vigneto-service.js');
    const vigneti = (await getAllVigneti()).filter((v) => !terrenoId || String(v.terrenoId || '') === terrenoId);
    for (const vigneto of vigneti) {
      spingi(await getTrattamenti(vigneto.id), { vignetoId: vigneto.id, terrenoId: vigneto.terrenoId });
    }
  } catch (e) { /* modulo assente */ }
  try {
    const { getAllFrutteti } = await import('../../modules/frutteto/services/frutteti-service.js');
    const { getTrattamenti } = await import('../../modules/frutteto/services/trattamenti-frutteto-service.js');
    const frutteti = (await getAllFrutteti()).filter((v) => !terrenoId || String(v.terrenoId || '') === terrenoId);
    for (const frutteto of frutteti) {
      spingi(await getTrattamenti(frutteto.id), { fruttetoId: frutteto.id, terrenoId: frutteto.terrenoId });
    }
  } catch (e) { /* modulo assente */ }
  try {
    const { getAllTrattamentiSeminativo } = await import('../../modules/seminativo/services/trattamenti-service.js');
    spingi(await getAllTrattamentiSeminativo(), {});
  } catch (e) { /* modulo assente */ }
  try {
    const { getAllTrattamentiOrticole } = await import('../../modules/orticole/services/trattamenti-service.js');
    spingi(await getAllTrattamentiOrticole(), {});
  } catch (e) { /* modulo assente */ }
  await integraTrattamentiEseguitiDaLavori(out, filtro);
  return out;
}

async function lavoriDelTerreno(terrenoId, lavori) {
  if (Array.isArray(lavori)) return lavori;
  if (!terrenoId) return [];
  try {
    const { getLavoriByTerreno } = await import('../../core/services/lavori-service.js');
    return await getLavoriByTerreno(terrenoId) || [];
  } catch (e) {
    return [];
  }
}

/**
 * Calcola l'avviso e lo scrive nel box. Se non serve, il box resta nascosto.
 */
const seqAvvisoCarenza = new Map();

export async function aggiornaAvvisoCarenzaRaccolta({
  box,
  dataRaccolta,
  coltura,
  verbo,
  trattamenti,
  terrenoId,
  lavori,
  tipoLavoro,
  terrenoColtura,
  gatingAttivo,
  tenant,
  now,
  retrocompatAttiva
} = {}) {
  if (!box) return null;
  if (!(await isModuloTrattamentiAttivoAsync({ gatingAttivo, tenant, now, retrocompatAttiva }))) {
    nascondiBoxModuloSpento(box);
    return null;
  }
  const idBox = box.id || 'avviso-carenza-raccolta';
  const seq = (seqAvvisoCarenza.get(idBox) || 0) + 1;
  seqAvvisoCarenza.set(idBox, seq);
  const lista = allineaTrattamentiAiLavori(
    Array.isArray(trattamenti) ? trattamenti : [],
    await lavoriDelTerreno(terrenoId, lavori)
  );
  const righe = lista.flatMap((trattamento) => trattamento.prodotti || []);
  let legami = { vocabolario: null, schedaPerRiga: () => null };
  try {
    const pacchetto = await caricaPacchettoPerRighe(righe, () => null);
    legami = legamiScheda(pacchetto, () => null);
  } catch (e) {
    legami = { vocabolario: null, schedaPerRiga: () => null };
  }
  if (seqAvvisoCarenza.get(idBox) !== seq) return null;
  const esito = avvisoCarenzaRaccolta({
    dataRaccolta,
    coltura,
    verbo: verbo || verboRaccolta({ coltura, tipoLavoro, terrenoColtura }),
    trattamenti: lista,
    vocabolario: legami.vocabolario,
    schedaPerRiga: legami.schedaPerRiga
  });
  if (seqAvvisoCarenza.get(idBox) !== seq) return null;
  scriviBoxCarenza(box, esito);
  return esito;
}

export function installaAvvisoCarenzaVendemmia({ vigneti } = {}) {
  const form = document.getElementById('vendemmia-form');
  if (!form || form.dataset.avvisoCarenza === '1') return;
  form.dataset.avvisoCarenza = '1';
  let seq = 0;
  const aggiorna = async () => {
    const mio = ++seq;
    try {
    if (!(await isModuloTrattamentiAttivoAsync())) {
      nascondiBoxModuloSpento(document.getElementById('avviso-carenza-raccolta'));
      return;
    }
    const vignetoId = document.getElementById('vignetoId')?.value || '';
    const data = document.getElementById('data')?.value || '';
    const elenco = typeof vigneti === 'function' ? vigneti() : [];
    const vigneto = (elenco || []).find((voce) => voce && voce.id === vignetoId);
    const { colturaSchedaRegistro } = await import('../../core/config/registro-trattamenti-specie.js');
    const coltura = vigneto
      ? colturaSchedaRegistro({ modulo: 'vigneto', destinazioneUva: vigneto.destinazioneUva })
      : '';
    const trattamenti = vignetoId ? await caricaTrattamentiPerCarenza({ vignetoId, terrenoId: vigneto && vigneto.terrenoId }) : [];
    if (mio !== seq) return;
    await aggiornaAvvisoCarenzaRaccolta({
      box: document.getElementById('avviso-carenza-raccolta'),
      dataRaccolta: data,
      coltura,
      verbo: 'vendemmiare',
      trattamenti,
      terrenoId: vigneto && vigneto.terrenoId
    });
    } catch (err) {
      console.error('[VENDEMMIA] avviso carenza', err);
    }
  };
  aggiornaVendemmia = aggiorna;
  const suCampo = (evento) => {
    const id = evento.target && evento.target.id;
    if (id === 'vignetoId' || id === 'data') aggiorna();
  };
  form.addEventListener('change', suCampo);
  form.addEventListener('input', (evento) => {
    if (evento.target && evento.target.id === 'data') aggiorna();
  });
}

export function installaAvvisoCarenzaFrutteto({ frutteti } = {}) {
  const form = document.getElementById('raccolta-form');
  if (!form || form.dataset.avvisoCarenza === '1') return;
  form.dataset.avvisoCarenza = '1';
  let seq = 0;
  const aggiorna = async () => {
    const mio = ++seq;
    try {
    if (!(await isModuloTrattamentiAttivoAsync())) {
      nascondiBoxModuloSpento(document.getElementById('avviso-carenza-raccolta'));
      return;
    }
    const fruttetoId = document.getElementById('fruttetoId')?.value || '';
    const data = document.getElementById('data')?.value || '';
    const elenco = typeof frutteti === 'function' ? frutteti() : [];
    const frutteto = (elenco || []).find((voce) => voce && voce.id === fruttetoId);
    const { colturaSchedaRegistro } = await import('../../core/config/registro-trattamenti-specie.js');
    const coltura = frutteto
      ? colturaSchedaRegistro({ modulo: 'frutteto', specie: frutteto.specie })
      : '';
    const trattamenti = fruttetoId
      ? await caricaTrattamentiPerCarenza({ fruttetoId, terrenoId: frutteto && frutteto.terrenoId })
      : [];
    if (mio !== seq) return;
    await aggiornaAvvisoCarenzaRaccolta({
      box: document.getElementById('avviso-carenza-raccolta'),
      dataRaccolta: data,
      coltura,
      verbo: 'raccogliere',
      trattamenti,
      terrenoId: frutteto && frutteto.terrenoId
    });
    } catch (err) {
      console.error('[FRUTTETO] avviso carenza', err);
    }
  };
  aggiornaFrutteto = aggiorna;
  const suCampo = (evento) => {
    const id = evento.target && evento.target.id;
    if (id === 'fruttetoId' || id === 'data') aggiorna();
  };
  form.addEventListener('change', suCampo);
  form.addEventListener('input', (evento) => {
    if (evento.target && evento.target.id === 'data') aggiorna();
  });
}

export async function aggiornaAvvisoCarenzaDaRiga({
  box,
  dataRaccolta,
  terrenoId,
  campagnaId,
  coltura,
  verbo,
  gatingAttivo,
  tenant,
  now,
  retrocompatAttiva
} = {}) {
  if (!(await isModuloTrattamentiAttivoAsync({ gatingAttivo, tenant, now, retrocompatAttiva }))) {
    nascondiBoxModuloSpento(box);
    return null;
  }
  const trattamenti = await caricaTrattamentiPerCarenza({ terrenoId, campagnaId });
  return aggiornaAvvisoCarenzaRaccolta({
    box,
    dataRaccolta,
    coltura: coltura || '',
    verbo: verbo || 'raccogliere',
    trattamenti,
    terrenoId
  });
}

let seqAttivita = 0;
let aggiornaAttivita = null;
let timerAttivita = null;
let aggiornaVendemmia = null;
let aggiornaFrutteto = null;
const ATTESA_LETTURA_MS = 400;

export function azzeraBoxCarenza(box) {
  scriviBoxCarenza(box, null);
}

function pianificaAttivita(subito) {
  if (timerAttivita) clearTimeout(timerAttivita);
  if (subito) {
    timerAttivita = null;
    if (aggiornaAttivita) aggiornaAttivita();
    return;
  }
  timerAttivita = setTimeout(() => {
    timerAttivita = null;
    if (aggiornaAttivita) aggiornaAttivita();
  }, ATTESA_LETTURA_MS);
}

export function aggiornaAvvisoCarenzaAttivitaOra() {
  pianificaAttivita(true);
}

export function azzeraAvvisoCarenzaAttivita() {
  if (timerAttivita) clearTimeout(timerAttivita);
  timerAttivita = null;
  azzeraBoxCarenza(typeof document !== 'undefined' ? document.getElementById('avviso-carenza-attivita') : null);
}

export function aggiornaAvvisoCarenzaVendemmiaOra() {
  if (aggiornaVendemmia) return aggiornaVendemmia();
  azzeraBoxCarenza(typeof document !== 'undefined' ? document.getElementById('avviso-carenza-raccolta') : null);
  return null;
}

export function aggiornaAvvisoCarenzaFruttetoOra() {
  if (aggiornaFrutteto) return aggiornaFrutteto();
  azzeraBoxCarenza(typeof document !== 'undefined' ? document.getElementById('avviso-carenza-raccolta') : null);
  return null;
}

export function azzeraAvvisoCarenzaRaccolta() {
  azzeraBoxCarenza(typeof document !== 'undefined' ? document.getElementById('avviso-carenza-raccolta') : null);
}

/**
 * Diario attività. In Conto Terzi il box non compare: il registro non è dell'azienda.
 * Il salvataggio non viene toccato.
 */
export function installaAvvisoCarenzaAttivita({ contoTerzi } = {}) {
  const form = document.getElementById('attivita-form');
  if (!form || form.dataset.avvisoCarenza === '1') return;
  form.dataset.avvisoCarenza = '1';
  const aggiorna = async () => {
    const seq = ++seqAttivita;
    try {
    const box = document.getElementById('avviso-carenza-attivita');
    if (!box) return;
    if (!(await isModuloTrattamentiAttivoAsync())) {
      nascondiBoxModuloSpento(box);
      return;
    }
    if (typeof contoTerzi === 'function' && contoTerzi()) {
      scriviBoxCarenza(box, null);
      return;
    }
    const tipoGerarchico = document.getElementById('attivita-tipo-lavoro-gerarchico');
    const tipoPiatto = document.getElementById('attivita-tipo-lavoro');
    const tipo = (tipoGerarchico && tipoGerarchico.value) || (tipoPiatto && tipoPiatto.value) || '';
    if (!tipoLavoroRaccolta(tipo).eRaccolta) {
      scriviBoxCarenza(box, null);
      return;
    }
    const terrenoId = document.getElementById('attivita-terreno')?.value || '';
    const data = document.getElementById('attivita-data')?.value || '';
    let terrenoColtura = '';
    let coltura = '';
    let terreno = null;
    try {
      const { getTerreno } = await import('../../core/services/terreni-service.js');
      terreno = terrenoId ? await getTerreno(terrenoId) : null;
      terrenoColtura = terreno && terreno.coltura ? terreno.coltura : '';
    } catch (e) { terrenoColtura = ''; }
    let trattamenti = [];
    try {
      const { contestoRegistroTerreno } = await import('./registro-trattamenti-passaggi.js');
      const ctx = terrenoId ? await contestoRegistroTerreno(terrenoId, terreno ? { terreno } : {}) : null;
      coltura = (ctx && ctx.specie) || '';
    } catch (e) { coltura = ''; }
    trattamenti = terrenoId ? await caricaTrattamentiPerCarenza({ terrenoId }) : [];
    if (seq !== seqAttivita) return;
    if (!coltura) coltura = terrenoColtura;
    await aggiornaAvvisoCarenzaRaccolta({
      box,
      dataRaccolta: data,
      coltura,
      tipoLavoro: tipo,
      terrenoColtura,
      trattamenti,
      terrenoId
    });
    } catch (err) {
      console.error('[DIARIO] avviso carenza', err);
    }
  };
  aggiornaAttivita = aggiorna;
  form.addEventListener('change', (evento) => {
    const id = evento.target && evento.target.id;
    if (id === 'attivita-data' || id === 'attivita-terreno' || id === 'attivita-tipo-lavoro' || id === 'attivita-tipo-lavoro-gerarchico') {
      pianificaAttivita(false);
    }
  });
  form.addEventListener('input', (evento) => {
    if (evento.target && evento.target.id === 'attivita-data') pianificaAttivita(false);
  });
}

/**
 * Miscela del trattamento nel Diario attività.
 * Riusa la stessa sezione dei lavori, con gli id del form attività.
 * @module core/js/attivita-miscela
 */

import {
  aggiornaSezioneMiscelaLavoro,
  caricaProdottiMiscelaNelForm,
  avvisiMiscelaLavoro,
  componiMiscelaDalForm,
  configuraMiscelaPerModuli,
  ID_FORM_MISCELA_ATTIVITA,
  installaMiscelaLavoro,
  registraCaricamentoProdottiMiscela,
  scriviMiscelaNelForm,
  scriviAnteprimaMiscela,
  azzeraAvvisoRegistroForm,
  mostraAvvisoRegistroForm,
  tipoLavoroETrattamento,
  tipoLavoroEConcimazione,
  tipoLavoroConSeme,
  tipoLavoroMostraProdotti,
  usaFormMiscela
} from '../../shared/js/registro-trattamenti-lavoro.js';
import {
  chiediSemaforoPianificazione,
  collegaSemaforoPianificazione
} from '../../shared/js/registro-trattamenti-lavoro-semaforo.js';
import { isModuloTrattamentiAttivoAsync } from '../../shared/js/modulo-trattamenti-gate.js';

function terreniDiario() {
  return (typeof window !== 'undefined' && window.attivitaState && window.attivitaState.terreniList) || [];
}

async function specieTerrenoDiario() {
  const terrenoId = document.getElementById('attivita-terreno')?.value || '';
  if (!terrenoId) return '';
  try {
    const { contestoRegistroTerreno } = await import('../../shared/js/registro-trattamenti-passaggi.js');
    const ctx = await contestoRegistroTerreno(terrenoId, { terreni: terreniDiario() });
    return (ctx && ctx.specie) || '';
  } catch (err) {
    console.warn('[ATTIVITA] coltura registro', err);
    return '';
  }
}

function idsDiario() {
  return Object.assign({}, ID_FORM_MISCELA_ATTIVITA, {
    risolviColtura: specieTerrenoDiario
  });
}

function lavoroCollegatoCorrente() {
  const form = document.getElementById('attivita-form');
  return (form && form.dataset.lavoroCollegato) || '';
}

export function impostaLavoroCollegatoMiscela(lavoroId) {
  const form = document.getElementById('attivita-form');
  if (!form) return;
  if (lavoroId) form.dataset.lavoroCollegato = String(lavoroId);
  else delete form.dataset.lavoroCollegato;
}

async function caricaProdottiMiscelaDiario() {
  usaFormMiscela(idsDiario());
  const specie = await specieTerrenoDiario();
  try {
    const esito = await caricaProdottiMiscelaNelForm({
      getProdotti: async () => {
        const { getAllProdotti } = await import('../../modules/magazzino/services/prodotti-service.js');
        return await getAllProdotti({ soloAttivi: true }) || [];
      },
      specie
    });
    if (esito && esito.esito === 'errore') {
      console.warn('[ATTIVITA] prodotti miscela', esito.errore);
    }
  } catch (err) {
    console.warn('[ATTIVITA] prodotti miscela', err);
  }
}

async function contestoSemaforoDiario() {
  const terrenoId = document.getElementById('attivita-terreno')?.value || '';
  const data = document.getElementById('attivita-data')?.value || '';
  const attrezzoId = document.getElementById('attivita-attrezzo')?.value || '';
  const macchine = (window.attivitaState && window.attivitaState.macchineList) || [];
  const attrezzo = macchine.find((a) => a && a.id === attrezzoId) || null;
  let precedenti = [];
  let specie = null;
  try {
    const { contestoRegistroTerreno, unisciPassaggiLavoriPianificati } = await import('../../shared/js/registro-trattamenti-passaggi.js');
    const ctx = await contestoRegistroTerreno(terrenoId, { terreni: terreniDiario() });
    specie = ctx && ctx.specie;
    precedenti = unisciPassaggiLavoriPianificati(ctx && ctx.passaggi, [], {
      terrenoId,
      lavoroIdEscluso: '',
      includiLavoriSenzaScheda: true
    });
  } catch (err) {
    console.warn('[ATTIVITA] passaggi registro', err);
  }
  let prodotti = [];
  try {
    const { getAllProdotti } = await import('../../modules/magazzino/services/prodotti-service.js');
    prodotti = await getAllProdotti({ soloAttivi: true }) || [];
  } catch (err) {
    prodotti = [];
  }
  return {
    terreni: terreniDiario(),
    terrenoId,
    data,
    lavoroId: '',
    specie,
    precedenti,
    prodotti,
    attrezzo
  };
}

export function aggiornaMiscelaDiario(options = {}) {
  usaFormMiscela(idsDiario());
  return aggiornaSezioneMiscelaLavoro(Object.assign({
    lavoroId: lavoroCollegatoCorrente()
  }, options));
}

export function portaSguardoSullaMiscela() {
  usaFormMiscela(idsDiario());
  const esito = aggiornaMiscelaDiario();
  if (!esito || !esito.visibile) return;
  const section = document.getElementById('attivita-miscela-section');
  if (section && typeof section.scrollIntoView === 'function') {
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

export async function ripristinaMiscelaDiario(attivita) {
  usaFormMiscela(idsDiario());
  azzeraAvvisoRegistroForm();
  impostaLavoroCollegatoMiscela(attivita && attivita.lavoroId);
  installaMiscelaLavoro({ ids: idsDiario() });
  collegaSemaforoPianificazione(() => contestoSemaforoDiario());
  const miscela = attivita && attivita.miscelaPrevista;
  if (miscela) {
    scriviMiscelaNelForm(miscela);
    const anteprima = document.getElementById('attivita-miscela-anteprima');
    if (anteprima) scriviAnteprimaMiscela(anteprima, miscela);
  } else {
    scriviMiscelaNelForm(null);
  }
  aggiornaMiscelaDiario();
  await caricaProdottiMiscelaDiario();
  if (miscela) {
    scriviMiscelaNelForm(miscela);
    const anteprima = document.getElementById('attivita-miscela-anteprima');
    if (anteprima) scriviAnteprimaMiscela(anteprima, miscela);
  }
  aggiornaMiscelaDiario();
  if (attivita && Array.isArray(attivita.registroAvvisi) && attivita.registroAvvisi.length) {
    mostraAvvisoRegistroForm(attivita.registroAvvisi);
  }
  chiediSemaforoPianificazione({ subito: true });
}

async function ricalcolaAvvisoRegistroDiario() {
  usaFormMiscela(idsDiario());
  const sel = document.getElementById('attivita-tipo-lavoro-gerarchico');
  const nomeTipo = sel && sel.selectedIndex >= 0 ? (sel.options[sel.selectedIndex].text || sel.value || '') : '';
  if (!tipoLavoroETrattamento(nomeTipo)) {
    azzeraAvvisoRegistroForm();
    return;
  }
  const terrenoId = document.getElementById('attivita-terreno')?.value || '';
  const data = document.getElementById('attivita-data')?.value || '';
  const miscela = componiMiscelaDalForm(null, null);
  let precedenti = [];
  let specie = null;
  try {
    const { contestoRegistroTerreno, unisciPassaggiLavoriPianificati } = await import('../../shared/js/registro-trattamenti-passaggi.js');
    const ctx = await contestoRegistroTerreno(terrenoId, { terreni: (window.attivitaState && window.attivitaState.terreniList) || [] });
    precedenti = unisciPassaggiLavoriPianificati(ctx && ctx.passaggi, [], {
      terrenoId,
      lavoroIdEscluso: '',
      includiLavoriSenzaScheda: true
    });
    specie = ctx && ctx.specie;
  } catch (err) {
    console.warn('[ATTIVITA] ricalcolo avviso registro', err);
  }
  mostraAvvisoRegistroForm(avvisiMiscelaLavoro({
    miscela,
    terrenoId,
    data,
    precedenti,
    prodottiAnagrafica: [],
    specie
  }));
}

export function avviaMiscelaDiario(moduli = []) {
  usaFormMiscela(idsDiario());
  registraCaricamentoProdottiMiscela(() => { caricaProdottiMiscelaDiario(); });
  configuraMiscelaPerModuli(moduli);
  installaMiscelaLavoro({ ids: idsDiario() });
  collegaSemaforoPianificazione(() => contestoSemaforoDiario());
  const form = document.getElementById('attivita-form');
  if (form && form.dataset.miscelaDiario !== '1') {
    form.dataset.miscelaDiario = '1';
    form.addEventListener('change', (evento) => {
      const id = evento.target && evento.target.id;
      if (id === 'attivita-terreno' || id === 'attivita-tipo-lavoro-gerarchico'
        || id === 'attivita-categoria-principale' || id === 'attivita-sottocategoria'
        || id === 'attivita-miscela-prodotto' || id === 'attivita-miscela-nome') {
        import('../../shared/js/registro-trattamenti-lavoro.js')
          .then((m) => { if (m && m.azzeraAvvisoRegistroForm) m.azzeraAvvisoRegistroForm(); })
          .catch(() => {});
        aggiornaMiscelaDiario();
        caricaProdottiMiscelaDiario();
        ricalcolaAvvisoRegistroDiario();
      }
    });
  }
  aggiornaMiscelaDiario();
}

/**
 * Prepara la miscela da salvare sull'attività. Stesse conferme dei lavori.
 * @returns {Promise<{ annullato: boolean, conserva?: boolean, miscela: object|null, avvisi: string[], conformita: object|null, confermatoIl: string|null, sezioneAttiva: boolean }>}
 */
export async function miscelaAttivitaPerSalvataggio({
  terreni = [],
  terrenoId,
  data,
  tipoLavoro,
  attrezzoId,
  attivitaOriginale = null,
  lavoroId = null
} = {}) {
  if (lavoroId) {
    return { annullato: false, conserva: true, miscela: undefined, avvisi: [], conformita: null, confermatoIl: null, sezioneAttiva: false };
  }
  usaFormMiscela(idsDiario());
  const sel = document.getElementById('attivita-tipo-lavoro-gerarchico');
  const nomeTipo = sel && sel.selectedIndex >= 0 ? (sel.options[sel.selectedIndex].text || sel.value || '') : '';
  const eConcimazione = tipoLavoroEConcimazione(nomeTipo) || tipoLavoroEConcimazione(tipoLavoro);
  const eTrattamento = tipoLavoroETrattamento(nomeTipo) || tipoLavoroETrattamento(tipoLavoro);
  const eSemina = tipoLavoroConSeme(nomeTipo) || tipoLavoroConSeme(tipoLavoro);
  const conMiscela = tipoLavoroMostraProdotti(nomeTipo) || tipoLavoroMostraProdotti(tipoLavoro);
  const prodottiSenzaRegistro = eConcimazione || eSemina || (conMiscela && !eTrattamento);
  if (!(await isModuloTrattamentiAttivoAsync()) && !prodottiSenzaRegistro) {
    return { annullato: false, conserva: true, miscela: undefined, avvisi: [], conformita: null, confermatoIl: null, sezioneAttiva: false };
  }
  if (!conMiscela) {
    return { annullato: false, miscela: null, avvisi: [], conformita: null, confermatoIl: null, sezioneAttiva: true };
  }
  const {
    avvisiMiscelaLavoro
  } = await import('../../shared/js/registro-trattamenti-lavoro.js');
  const {
    avvisiSenzaConteggioDoppione,
    messaggiConfermaPianificazione,
    pianificazioneGiaConfermata,
    valutaTrattamentoPianificato
  } = await import('../../shared/js/semaforo-etichetta-pianificazione.js');
  const { chiediSalvaComunque } = await import('../../shared/js/registro-trattamenti-conformita.js');
  const terreno = (terreni || []).find((t) => t && t.id === terrenoId);
  const { superficieComeScarico } = await import('../../shared/js/quantita-come-scarico.js');
  const ettariCalc = superficieComeScarico(null, terreno);
  const ettari = ettariCalc != null ? ettariCalc : (terreno && terreno.superficie != null ? Number(terreno.superficie) : null);
  const macchine = (window.attivitaState && window.attivitaState.macchineList) || [];
  const attrezzo = macchine.find((a) => a && a.id === attrezzoId) || null;
  const miscela = componiMiscelaDalForm(Number.isFinite(ettari) ? ettari : null, attrezzo);
  const anteprimaSubito = document.getElementById('attivita-miscela-anteprima');
  if (anteprimaSubito) scriviAnteprimaMiscela(anteprimaSubito, miscela);
  if (!eTrattamento) {
    return { annullato: false, miscela, avvisi: [], conformita: null, confermatoIl: null, sezioneAttiva: true };
  }
  let precedenti = [];
  let specie = null;
  try {
    const { contestoRegistroTerreno, unisciPassaggiLavoriPianificati } = await import('../../shared/js/registro-trattamenti-passaggi.js');
    const ctx = await contestoRegistroTerreno(terrenoId, { terreni });
    precedenti = unisciPassaggiLavoriPianificati(ctx && ctx.passaggi, [], {
      terrenoId,
      lavoroIdEscluso: '',
      includiLavoriSenzaScheda: true
    });
    specie = ctx && ctx.specie;
  } catch (err) {
    console.warn('[ATTIVITA] passaggi registro', err);
  }
  let prodotti = [];
  try {
    const { getAllProdotti } = await import('../../modules/magazzino/services/prodotti-service.js');
    prodotti = await getAllProdotti({ soloAttivi: true }) || [];
  } catch (err) {
    console.warn('[ATTIVITA] prodotti miscela', err);
  }
  const anagraficaDi = (riga) => (prodotti || []).find((prodotto) => prodotto && riga && prodotto.id === riga.prodottoId) || null;
  let conformita = { colore: 'grigio', motivi: [], perRiga: [], testiDaConfermare: [] };
  try {
    const { caricaPacchettoPerRighe, legamiScheda } = await import('../../shared/js/registro-trattamenti-conformita.js');
    const pacchetto = await caricaPacchettoPerRighe(miscela.prodotti || [], anagraficaDi);
    conformita = valutaTrattamentoPianificato({
      miscela,
      data,
      terrenoId,
      specie,
      lavoroId: '',
      precedenti,
      legami: legamiScheda(pacchetto, anagraficaDi),
      oggi: new Date(),
      superficieHa: Number.isFinite(ettari) ? ettari : null
    });
  } catch (err) {
    console.warn('[ATTIVITA] semaforo pianificazione', err);
  }
  const avvisiVecchi = avvisiMiscelaLavoro({
    miscela,
    terrenoId,
    data,
    precedenti,
    prodottiAnagrafica: prodotti,
    specie
  });
  const avvisi = avvisiSenzaConteggioDoppione(avvisiVecchi, conformita);
  const anteprima = document.getElementById('attivita-miscela-anteprima');
  if (anteprima) scriviAnteprimaMiscela(anteprima, miscela);
  const avvisoEl = document.getElementById('attivita-registro-avviso');
  if (avvisoEl) avvisoEl.textContent = avvisi.join(' ');
  const giaConfermata = pianificazioneGiaConfermata(attivitaOriginale, {
    miscela,
    data,
    terrenoId,
    stato: null
  });
  const messaggi = messaggiConfermaPianificazione(avvisi, conformita);
  let confermatoIl = null;
  if (!giaConfermata && messaggi.length) {
    const ok = chiediSalvaComunque(messaggi);
    if (!ok) return { annullato: true, miscela: null, avvisi: messaggi, conformita, confermatoIl: null, sezioneAttiva: true };
    if (conformita.testiDaConfermare && conformita.testiDaConfermare.length) {
      confermatoIl = new Date().toISOString();
    }
  } else if (giaConfermata && attivitaOriginale && attivitaOriginale.conformitaPianificazione) {
    confermatoIl = attivitaOriginale.conformitaPianificazione.confermatoIl || null;
  }
  const testi = (conformita.motivi || []).map((motivo) => motivo && motivo.testo).filter(Boolean);
  return {
    annullato: false,
    miscela,
    avvisi: [...new Set(avvisi.concat(testi))],
    conformita,
    confermatoIl,
    sezioneAttiva: true
  };
}

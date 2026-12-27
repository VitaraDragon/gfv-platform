/**
 * Attesa visibile mentre si registra la chiusura di un lavoro e si scarica il magazzino.
 * Linguaggio da campo: niente termini da programma.
 *
 * @module shared/js/chiusura-lavoro-attesa
 */

export const MESSAGGIO_ATTESA_CHIUSURA_LAVORO =
  'Registrazione lavoro e scarico magazzino in corso, attendi…';

const OVERLAY_ID = 'gfv-chiusura-lavoro-attesa';
const SELETTORE_PULSANTI = [
  'button[onclick*="completaLavoro"]',
  'button[onclick*="approvaLavoro"]',
  '#lavoro-form button[type="submit"]',
  'button[onclick*="salvaAttivitaRapida"]'
].join(',');

let profondita = 0;
let pulsantiDisabilitati = [];
let beforeUnloadHandler = null;

function documentoCorrente() {
  return typeof document !== 'undefined' ? document : null;
}

function onBeforeUnload(event) {
  event.preventDefault();
  event.returnValue = MESSAGGIO_ATTESA_CHIUSURA_LAVORO;
  return MESSAGGIO_ATTESA_CHIUSURA_LAVORO;
}

function mostraOverlay(doc) {
  if (!doc || !doc.body) return;
  let overlay = doc.getElementById(OVERLAY_ID);
  if (!overlay) {
    overlay = doc.createElement('div');
    overlay.id = OVERLAY_ID;
    overlay.setAttribute('role', 'alertdialog');
    overlay.setAttribute('aria-live', 'assertive');
    overlay.setAttribute('aria-busy', 'true');
    overlay.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:10050',
      'background:rgba(15,23,42,0.45)',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'padding:24px'
    ].join(';');
    const box = doc.createElement('div');
    box.style.cssText = [
      'background:#fff',
      'color:#1f2937',
      'border-radius:12px',
      'padding:20px 24px',
      'max-width:420px',
      'font-size:1.05rem',
      'line-height:1.45',
      'box-shadow:0 10px 30px rgba(0,0,0,0.2)',
      'text-align:center'
    ].join(';');
    box.textContent = MESSAGGIO_ATTESA_CHIUSURA_LAVORO;
    overlay.appendChild(box);
    doc.body.appendChild(overlay);
  } else {
    overlay.style.display = 'flex';
  }
}

function nascondiOverlay(doc) {
  if (!doc) return;
  const overlay = doc.getElementById(OVERLAY_ID);
  if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
}

function disabilitaPulsanti(doc, extra) {
  pulsantiDisabilitati = [];
  if (!doc) return;
  const visti = new Set();
  const lista = [];
  doc.querySelectorAll(SELETTORE_PULSANTI).forEach((btn) => lista.push(btn));
  (Array.isArray(extra) ? extra : []).forEach((btn) => {
    if (btn) lista.push(btn);
  });
  lista.forEach((btn) => {
    if (!btn || visti.has(btn)) return;
    visti.add(btn);
    pulsantiDisabilitati.push({ btn, eraDisabilitato: !!btn.disabled });
    btn.disabled = true;
  });
}

function riabilitaPulsanti() {
  pulsantiDisabilitati.forEach(({ btn, eraDisabilitato }) => {
    if (btn) btn.disabled = eraDisabilitato;
  });
  pulsantiDisabilitati = [];
}

function attivaBeforeUnload() {
  if (typeof window === 'undefined' || beforeUnloadHandler) return;
  beforeUnloadHandler = onBeforeUnload;
  window.addEventListener('beforeunload', beforeUnloadHandler);
}

function rimuoviBeforeUnload() {
  if (typeof window === 'undefined' || !beforeUnloadHandler) return;
  window.removeEventListener('beforeunload', beforeUnloadHandler);
  beforeUnloadHandler = null;
}

function segnaFinestra(attiva) {
  if (typeof window === 'undefined') return;
  window.__gfvChiusuraLavoroInCorso = !!attiva;
}

/**
 * @returns {boolean}
 */
export function attesaChiusuraLavoroAttiva() {
  return profondita > 0;
}

/**
 * @returns {boolean}
 */
export function beforeUnloadChiusuraLavoroAttivo() {
  return !!beforeUnloadHandler;
}

/**
 * @param {{ pulsanti?: Element[] }} [opts]
 */
export function iniziaAttesaChiusuraLavoro(opts = {}) {
  profondita += 1;
  if (profondita > 1) return;
  const doc = documentoCorrente();
  mostraOverlay(doc);
  disabilitaPulsanti(doc, opts && opts.pulsanti);
  attivaBeforeUnload();
  segnaFinestra(true);
}

export function fineAttesaChiusuraLavoro() {
  if (profondita === 0) return;
  profondita -= 1;
  if (profondita > 0) return;
  const doc = documentoCorrente();
  nascondiOverlay(doc);
  riabilitaPulsanti();
  rimuoviBeforeUnload();
  segnaFinestra(false);
}

/**
 * Esegue la chiusura tenendo overlay, pulsanti e beforeunload fino al termine.
 * @template T
 * @param {() => Promise<T>} lavoro
 * @param {{ pulsanti?: Element[] }} [opts]
 * @returns {Promise<T>}
 */
export async function conAttesaChiusuraLavoro(lavoro, opts = {}) {
  iniziaAttesaChiusuraLavoro(opts);
  try {
    return await lavoro();
  } finally {
    fineAttesaChiusuraLavoro();
  }
}

/** Solo test: azzera overlay e listener. */
export function resetAttesaChiusuraLavoroPerTest() {
  profondita = 0;
  const doc = documentoCorrente();
  nascondiOverlay(doc);
  riabilitaPulsanti();
  rimuoviBeforeUnload();
  segnaFinestra(false);
}

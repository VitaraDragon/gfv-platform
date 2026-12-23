/**
 * Conferma rapida della miscela quando l'operaio chiude un lavoro di trattamento.
 * La risposta va nelle note del lavoro: è il campo che operaio e caposquadra possono già scrivere.
 * Il manager la ritrova nel dettaglio lavoro e nelle note del trattamento.
 * @module shared/js/miscela-conferma-operaio
 */

export const PREFISSO_NOTA_MISCELA = 'Miscela:';

/** Vera se il lavoro ha una miscela prevista con almeno un prodotto. */
export function lavoroHaMiscelaPrevista(lavoro) {
  const m = lavoro && lavoro.miscelaPrevista;
  return !!(m && Array.isArray(m.prodotti) && m.prodotti.length);
}

function dataItaliana(data) {
  const d = data instanceof Date ? data : new Date(data || Date.now());
  if (Number.isNaN(d.getTime())) return '';
  const gg = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return gg + '/' + mm + '/' + d.getFullYear();
}

/**
 * Riga da salvare nelle note. Sempre in italiano: la legge il manager.
 * @param {{ conforme: boolean, nota?: string, nome?: string, data?: Date|string }} risposta
 */
export function testoNotaMiscela({ conforme, nota, nome, data } = {}) {
  const chi = [String(nome || '').trim(), dataItaliana(data)].filter(Boolean).join(', ');
  const dettaglio = String(nota || '').replace(/\s+/g, ' ').trim();
  let testo = PREFISSO_NOTA_MISCELA + ' ' + (conforme ? 'usata quella prevista' : 'cambiata');
  if (!conforme && dettaglio) testo += ' — ' + dettaglio;
  if (chi) testo += ' (' + chi + ')';
  return testo;
}

/** Riga «Miscela: …» già presente nelle note, se c'è. */
export function estraiNotaMiscela(note) {
  const righe = String(note || '').split(/\r?\n/);
  const trovata = righe.find((r) => r.trim().startsWith(PREFISSO_NOTA_MISCELA));
  return trovata ? trovata.trim() : '';
}

/** Note con la riga della miscela: sostituisce quella vecchia, altrimenti la aggiunge in fondo. */
export function noteConMiscela(noteEsistenti, rigaMiscela) {
  const riga = String(rigaMiscela || '').trim();
  const righe = String(noteEsistenti || '').split(/\r?\n/).filter((r) => !r.trim().startsWith(PREFISSO_NOTA_MISCELA));
  while (righe.length && !righe[righe.length - 1].trim()) righe.pop();
  if (riga) righe.push(riga);
  return righe.join('\n');
}

/** Note del trattamento con la risposta dell'operaio presa dalle note del lavoro. */
export function noteTrattamentoConMiscelaLavoro(noteTrattamento, noteLavoro) {
  const riga = estraiNotaMiscela(noteLavoro);
  if (!riga) return String(noteTrattamento || '');
  if (estraiNotaMiscela(noteTrattamento) === riga) return String(noteTrattamento || '');
  return noteConMiscela(noteTrattamento, riga);
}

/**
 * Passaggio leggero: due bottoni grandi, il secondo apre una nota breve facoltativa.
 * Chiudere senza scegliere non salva nulla (risolve null).
 * @param {{ traduci?: (key: string) => string, documento?: Document }} [opzioni]
 * @returns {Promise<{ conforme: boolean, nota: string }|null>}
 */
export function chiediConfermaMiscela(opzioni = {}) {
  const doc = opzioni.documento || (typeof document !== 'undefined' ? document : null);
  if (!doc || !doc.body) return Promise.resolve(null);
  const t = typeof opzioni.traduci === 'function' ? opzioni.traduci : (k) => k;
  return new Promise((resolve) => {
    const sfondo = doc.createElement('div');
    sfondo.className = 'gfv-miscela-conferma';
    sfondo.setAttribute('role', 'dialog');
    sfondo.setAttribute('aria-modal', 'true');
    sfondo.style.cssText = 'position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;padding:16px;';
    const card = doc.createElement('div');
    card.style.cssText = 'background:#fff;border-radius:12px;padding:18px;max-width:420px;width:100%;box-shadow:0 8px 24px rgba(0,0,0,0.25);';
    const titolo = doc.createElement('h3');
    titolo.style.cssText = 'margin:0 0 14px;font-size:18px;';
    titolo.textContent = t('miscela.confirmTitle');
    const stileBottone = 'display:block;width:100%;padding:14px;margin:0 0 10px;font-size:16px;border-radius:10px;border:0;cursor:pointer;';
    const btnUguale = doc.createElement('button');
    btnUguale.type = 'button';
    btnUguale.setAttribute('data-miscela-conforme', '1');
    btnUguale.style.cssText = stileBottone + 'background:#2e7d32;color:#fff;';
    btnUguale.textContent = t('miscela.confirmSame');
    const btnCambiata = doc.createElement('button');
    btnCambiata.type = 'button';
    btnCambiata.setAttribute('data-miscela-cambiata', '1');
    btnCambiata.style.cssText = stileBottone + 'background:#f0ad4e;color:#000;';
    btnCambiata.textContent = t('miscela.confirmChanged');
    const zonaNota = doc.createElement('div');
    zonaNota.hidden = true;
    const etichetta = doc.createElement('label');
    etichetta.style.cssText = 'display:block;margin:4px 0 6px;font-size:14px;';
    etichetta.textContent = t('miscela.confirmNote');
    const nota = doc.createElement('textarea');
    nota.rows = 2;
    nota.maxLength = 200;
    nota.setAttribute('data-miscela-nota', '1');
    nota.placeholder = t('miscela.confirmNotePh');
    nota.style.cssText = 'width:100%;box-sizing:border-box;font-size:15px;padding:8px;border-radius:8px;border:1px solid #ccc;';
    etichetta.appendChild(nota);
    const btnSalva = doc.createElement('button');
    btnSalva.type = 'button';
    btnSalva.setAttribute('data-miscela-salva', '1');
    btnSalva.style.cssText = stileBottone + 'background:#1565c0;color:#fff;margin-top:10px;';
    btnSalva.textContent = t('miscela.confirmSave');
    zonaNota.appendChild(etichetta);
    zonaNota.appendChild(btnSalva);
    card.appendChild(titolo);
    card.appendChild(btnUguale);
    card.appendChild(btnCambiata);
    card.appendChild(zonaNota);
    sfondo.appendChild(card);
    let chiuso = false;
    const chiudi = (esito) => {
      if (chiuso) return;
      chiuso = true;
      sfondo.remove();
      resolve(esito);
    };
    btnUguale.addEventListener('click', () => chiudi({ conforme: true, nota: '' }));
    btnCambiata.addEventListener('click', () => {
      zonaNota.hidden = false;
      btnCambiata.hidden = true;
      if (typeof nota.focus === 'function') nota.focus();
    });
    btnSalva.addEventListener('click', () => chiudi({ conforme: false, nota: String(nota.value || '').trim() }));
    sfondo.addEventListener('click', (evento) => {
      if (evento.target === sfondo) chiudi(null);
    });
    doc.body.appendChild(sfondo);
  });
}

/**
 * Menu «Prodotto» delle righe di trattamenti e concimazioni.
 * @module shared/js/prodotto-select-riga
 */

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function haNumeroEtichetta(riga) {
  const rif = riga && riga.riferimentoRiga;
  return !!String((riga && riga.numeroRegistrazioneLetto) || (rif && rif.numeroRegistrazione) || '').trim();
}

/**
 * Opzioni del menu di una riga. Il prodotto della riga resta scritto anche se non è
 * tra quelli attivi di magazzino o arriva dal catalogo etichette (senza prodotto di magazzino).
 */
export function htmlOpzioniProdottoRiga(riga, anagrafica) {
  const r = riga || {};
  const elenco = Array.isArray(anagrafica) ? anagrafica : [];
  const id = r.prodottoId ? String(r.prodottoId) : '';
  const nome = String(r.prodotto || r.nome || (r.riferimentoRiga && r.riferimentoRiga.nomeProdotto) || '').trim();
  const trovato = !!id && elenco.some((p) => p && String(p.id) === id);
  let html = '<option value="">— Seleziona o Altro —</option>';
  if (id && !trovato) {
    html += `<option value="${esc(id)}" data-nome="${esc(nome || id)}" selected>${esc(nome || id)}</option>`;
  } else if (!id && nome) {
    const testo = haNumeroEtichetta(r) ? nome + ' (da etichetta)' : nome;
    html += `<option value="" data-nome="${esc(nome)}" selected>${esc(testo)}</option>`;
  }
  return html + elenco.map((p) => {
    const sel = id && String(p.id) === id ? ' selected' : '';
    return `<option value="${esc(p.id)}"${sel}>${esc(p.nome || p.codice || p.id)}</option>`;
  }).join('');
}

/** Nome scritto sull'opzione scelta, quando il prodotto non è tra quelli attivi di magazzino. */
export function nomeOpzioneProdotto(select) {
  const opt = select && select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null;
  return opt ? String(opt.getAttribute('data-nome') || '').trim() : '';
}

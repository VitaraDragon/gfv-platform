/**
 * Checkbox «Registra scarico in magazzino» dei form trattamento (vigneto/frutteto, pagina condivisa).
 * Lo stato non si fida solo di `magazzinoMovimentoIds`: se i movimenti collegati non esistono più
 * (stornati da Magazzino → Movimenti) il checkbox resta deselezionato e compare una nota.
 *
 * @module shared/js/scarico-magazzino-ui
 */

import { moduloTrattamentiAttivoNota } from './modulo-trattamenti-gate.js';

export const NOTA_SCARICO_STORNATO = 'Scarico stornato da Movimenti';
export const NOTA_SCARICO_DA_LAVORO = 'Scarico già registrato alla chiusura del lavoro. Per variazioni o storni agisci da Magazzino → Movimenti.';
const NOTA_ID = 'trattamento-scarico-magazzino-nota';

function idsMovimento(t) {
  return t && Array.isArray(t.magazzinoMovimentoIds) ? t.magazzinoMovimentoIds.filter(Boolean) : [];
}

function idsScaricoDaLavoro(ids) {
  return (ids || []).filter((id) => String(id).startsWith('trattamento_lavoro_'));
}

/**
 * @param {{ magazzinoMovimentoIds?: string[], magazzinoScaricoStornatoIl?: unknown, lavoroId?: string }|null|undefined} t
 * @returns {Promise<{ checked: boolean, stornato: boolean, daLavoro: boolean }>}
 */
export async function risolviStatoScaricoMagazzino(t) {
  const ids = idsMovimento(t);
  const lavoroId = t && t.lavoroId ? String(t.lavoroId).trim() : '';
  if (!ids.length) {
    if (lavoroId) {
      try {
        const { getCollectionData } = await import('../../core/services/firebase-service.js');
        const { getCurrentTenantId } = await import('../../core/services/tenant-service.js');
        const tenantId = getCurrentTenantId();
        if (tenantId) {
          const docs = await getCollectionData('movimentiMagazzino', {
            tenantId,
            where: [['lavoroId', '==', lavoroId]]
          });
          const uscite = (Array.isArray(docs) ? docs : []).filter((doc) => {
            const tipo = String((doc && doc.tipo) || '').toLowerCase();
            return tipo === 'uscita' || tipo === 'scarico';
          });
          if (uscite.length) return { checked: true, stornato: false, daLavoro: true };
        }
      } catch (e) {
        console.warn('[scarico-magazzino-ui] uscite lavoro:', e);
      }
    }
    return { checked: false, stornato: !!(t && t.magazzinoScaricoStornatoIl), daLavoro: false };
  }
  try {
    const { getMovimento } = await import('../../modules/magazzino/services/movimenti-service.js');
    const esistenti = await Promise.all(ids.map((id) => getMovimento(id)));
    const almenoUno = esistenti.some(Boolean);
    const daLavoro = almenoUno && (!!lavoroId || idsScaricoDaLavoro(ids).length > 0);
    return { checked: almenoUno, stornato: !almenoUno, daLavoro };
  } catch (e) {
    // Lettura non riuscita: non so se i movimenti esistono, mantengo lo stato registrato sul trattamento.
    console.warn('[scarico-magazzino-ui] verifica movimenti:', e);
    return {
      checked: true,
      stornato: false,
      daLavoro: !!lavoroId || idsScaricoDaLavoro(ids).length > 0
    };
  }
}

function mostraNota(doc, scaricoGrp, testo, colore) {
  let nota = doc.getElementById(NOTA_ID);
  if (!nota) {
    nota = doc.createElement('small');
    nota.id = NOTA_ID;
    scaricoGrp.appendChild(nota);
  }
  nota.style.cssText = `display:block;color:${colore};margin-top:6px;margin-left:28px;`;
  nota.textContent = testo;
  nota.style.display = 'block';
}

/**
 * @param {{ magazzinoMovimentoIds?: string[], magazzinoScaricoStornatoIl?: unknown, lavoroId?: string }|null|undefined} t
 * @param {{ hasMagazzinoModule: boolean, doc?: Document, categoria?: string, moduloTrattamentiAttivo?: boolean }} opts
 * @returns {Promise<void>}
 */
export async function applyScaricoMagazzinoUi(t, opts) {
  const doc = (opts && opts.doc) || document;
  const scaricoGrp = doc.getElementById('trattamento-scarico-magazzino-group');
  const scaricoCb = doc.getElementById('trattamento-registra-scarico-magazzino');
  if (!scaricoGrp || !scaricoCb) return;
  const fitosanitario = opts && opts.categoria === 'trattamenti';
  const moduloTrattamenti = !fitosanitario
    || (opts.moduloTrattamentiAttivo !== undefined
      ? !!opts.moduloTrattamentiAttivo
      : moduloTrattamentiAttivoNota(opts));
  const attivo = !!(opts && opts.hasMagazzinoModule) && moduloTrattamenti;
  scaricoGrp.style.display = attivo ? 'block' : 'none';

  scaricoCb.disabled = false;
  let nota = doc.getElementById(NOTA_ID);
  if (nota) nota.style.display = 'none';
  if (!attivo) return;

  const stato = await risolviStatoScaricoMagazzino(t);
  scaricoCb.checked = stato.checked;

  if (stato.stornato) {
    mostraNota(doc, scaricoGrp, NOTA_SCARICO_STORNATO, '#b45309');
    scaricoCb.disabled = false;
    return;
  }

  if (stato.checked && stato.daLavoro) {
    scaricoCb.checked = true;
    scaricoCb.disabled = true;
    mostraNota(doc, scaricoGrp, NOTA_SCARICO_DA_LAVORO, '#445');
  }
}

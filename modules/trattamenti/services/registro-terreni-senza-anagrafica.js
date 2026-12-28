/**
 * Righe in sola lettura per terreni vigneto/frutteto senza anagrafica coltura.
 * @module modules/trattamenti/services/registro-terreni-senza-anagrafica
 */

import { getCurrentTenantId } from '../../../core/services/tenant-service.js';

function testo(v) {
  return String(v == null ? '' : v).trim();
}

function categoriaTerreno(terreno) {
  return testo(terreno && (terreno.colturaCategoria || terreno.categoriaColtura)).toLowerCase();
}

function terrenoDellaColtura(terreno, categoria) {
  const cat = categoriaTerreno(terreno);
  if (cat === categoria) return true;
  const nome = testo(terreno && terreno.coltura).toLowerCase();
  if (categoria === 'vigneto') {
    return nome.includes('vite') || nome.includes('vigneto') || nome.includes('uva');
  }
  if (categoria === 'frutteto') {
    return cat === 'frutteto';
  }
  return false;
}

function annoDi(val) {
  if (!val) return null;
  if (val instanceof Date) return val.getFullYear();
  if (typeof val.toDate === 'function') {
    const d = val.toDate();
    return d && d.getFullYear ? d.getFullYear() : null;
  }
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.getFullYear();
}

function dataDi(val) {
  if (!val) return new Date();
  if (val instanceof Date) return val;
  if (typeof val.toDate === 'function') return val.toDate();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

/**
 * @param {{
 *   categoria: 'vigneto'|'frutteto',
 *   idKey: string,
 *   impianti: Array<{ id?: string, terrenoId?: string }>,
 *   anno: number,
 *   filtroCategoria?: string,
 *   getCodiceCategoria: (tipo: string, cache: Map) => Promise<string>
 * }} opts
 */
export async function righeRegistroTerreniSenzaAnagrafica(opts) {
  const categoria = opts && opts.categoria;
  const idKey = (opts && opts.idKey) || (categoria === 'frutteto' ? 'fruttetoId' : 'vignetoId');
  const anno = opts && opts.anno;
  const filtroCategoria = (opts && opts.filtroCategoria) || 'trattamenti';
  const tenantId = getCurrentTenantId();
  if (!tenantId || !categoria || !anno) return [];

  const { getAllTerreni } = await import('../../../core/services/terreni-service.js');
  const { getLavoriByTerreno } = await import('../../../core/services/lavori-service.js');
  const { getAttivitaByTerreno } = await import('../../../core/services/attivita-service.js');
  const { nomeTerrenoPerStorico } = await import('../../../shared/js/terreno-archivio.js');

  const impianti = Array.isArray(opts.impianti) ? opts.impianti : [];
  const terreniConAnagrafica = new Set(
    impianti.map((imp) => testo(imp && imp.terrenoId)).filter(Boolean)
  );

  let terreni = [];
  try {
    terreni = (await getAllTerreni()) || [];
  } catch (_) {
    terreni = [];
  }

  const senza = terreni.filter((t) => t && t.id && terrenoDellaColtura(t, categoria) && !terreniConAnagrafica.has(String(t.id)));
  if (!senza.length) return [];

  const tipoCache = new Map();
  const rows = [];
  const notaAnagrafica = categoria === 'frutteto'
    ? 'Manca l\'anagrafica del frutteto: puoi solo consultare. Crea l\'anagrafica se vuoi completare la scheda.'
    : 'Manca l\'anagrafica del vigneto: puoi solo consultare. Crea l\'anagrafica se vuoi completare la scheda.';

  for (const terreno of senza) {
    const terrenoLabel = nomeTerrenoPerStorico(terreno, terreno.id);
    let lavoriRaw = [];
    let attivitaRaw = [];
    try {
      lavoriRaw = (await getLavoriByTerreno(terreno.id)) || [];
    } catch (_) { lavoriRaw = []; }
    try {
      attivitaRaw = (await getAttivitaByTerreno(terreno.id)) || [];
    } catch (_) { attivitaRaw = []; }

    for (const lavoro of lavoriRaw) {
      if (annoDi(lavoro.dataInizio || lavoro.data) !== anno) continue;
      const cod = await opts.getCodiceCategoria(lavoro.tipoLavoro || '', tipoCache);
      if (cod !== filtroCategoria) continue;
      rows.push({
        source: 'lavoro',
        lavoroId: lavoro.id,
        attivitaId: null,
        data: dataDi(lavoro.dataInizio || lavoro.data),
        lavoroLabel: lavoro.tipoLavoro || lavoro.nome || lavoro.id,
        terrenoLabel,
        terrenoId: terreno.id,
        terrenoStato: terreno.stato || null,
        [idKey]: '',
        solaLetturaSenzaAnagrafica: true,
        notaAnagraficaMancante: notaAnagrafica,
        note: lavoro.note || '',
        trattamento: null
      });
    }

    for (const att of attivitaRaw) {
      if (annoDi(att.data) !== anno) continue;
      const cod = await opts.getCodiceCategoria(att.tipoLavoro || '', tipoCache);
      if (cod !== filtroCategoria) continue;
      rows.push({
        source: 'attivita',
        lavoroId: null,
        attivitaId: att.id,
        data: dataDi(att.data),
        lavoroLabel: att.note || att.tipoLavoro || 'Attività',
        terrenoLabel,
        terrenoId: terreno.id,
        terrenoStato: terreno.stato || null,
        [idKey]: '',
        solaLetturaSenzaAnagrafica: true,
        notaAnagraficaMancante: notaAnagrafica,
        note: att.note || '',
        trattamento: null
      });
    }
  }

  rows.sort((a, b) => (b.data.getTime ? b.data.getTime() : 0) - (a.data.getTime ? a.data.getTime() : 0));
  return rows;
}

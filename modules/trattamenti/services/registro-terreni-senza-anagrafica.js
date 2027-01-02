/**
 * Righe in sola lettura per terreni vigneto/frutteto senza anagrafica coltura.
 * Include anche i lavori di un terreno con anagrafica se l'impianto non ha prodotto righe.
 * @module modules/trattamenti/services/registro-terreni-senza-anagrafica
 */

import { getCurrentTenantId } from '../../../core/services/tenant-service.js';
import { contestoFamigliaDaCategorie, famigliaColtura } from '../../../shared/js/coltura-terreno.js';
import {
  allegaMovimentiLavoroAlleRighe,
  campiLavoroPerRigaRegistro,
  caricaMovimentiUscitaRegistro,
  lavoroAmmessoInVistaEseguita
} from '../../../shared/js/riga-registro-da-lavoro.js';

function testo(v) {
  return String(v == null ? '' : v).trim();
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

function stessoAnno(val, anno) {
  const n = Number(anno);
  if (!Number.isFinite(n)) return false;
  return annoDi(val) === n;
}

function dataDi(val) {
  if (!val) return new Date();
  if (val instanceof Date) return val;
  if (typeof val.toDate === 'function') return val.toDate();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function lavoroAnnullato(lavoro) {
  return String((lavoro && lavoro.stato) || '').trim().toLowerCase() === 'annullato';
}

function chiaveRiga(row) {
  if (!row) return '';
  if (row.lavoroId) return 'lavoro:' + String(row.lavoroId);
  if (row.attivitaId) return 'attivita:' + String(row.attivitaId);
  return '';
}

async function caricaContestoFamiglia(opts) {
  if (opts && opts.contestoFamiglia) return opts.contestoFamiglia;
  try {
    const { getAllCategorie } = await import('../../../core/services/categorie-service.js');
    const categorie = await getAllCategorie({
      applicabileA: 'colture',
      orderBy: 'ordine'
    });
    return contestoFamigliaDaCategorie(categorie || []);
  } catch (_) {
    return {};
  }
}

/**
 * @param {{
 *   categoria: 'vigneto'|'frutteto',
 *   idKey: string,
 *   impianti: Array<{ id?: string, terrenoId?: string }>,
 *   anno: number,
 *   filtroCategoria?: string,
 *   getCodiceCategoria: (tipo: string, cache: Map) => Promise<string>,
 *   idsGiaPresenti?: string[],
 *   contestoFamiglia?: object
 * }} opts
 */
export async function righeRegistroTerreniSenzaAnagrafica(opts) {
  const categoria = opts && opts.categoria;
  const idKey = (opts && opts.idKey) || (categoria === 'frutteto' ? 'fruttetoId' : 'vignetoId');
  const anno = opts && opts.anno;
  const filtroCategoria = (opts && opts.filtroCategoria) || 'trattamenti';
  const tenantId = getCurrentTenantId();
  if (!tenantId || !categoria || anno == null || anno === '') return [];

  const { getAllTerreni } = await import('../../../core/services/terreni-service.js');
  const { getLavoriByTerreno } = await import('../../../core/services/lavori-service.js');
  const { getAttivitaByTerreno } = await import('../../../core/services/attivita-service.js');
  const { nomeTerrenoPerStorico } = await import('../../../shared/js/terreno-archivio.js');

  const impianti = Array.isArray(opts.impianti) ? opts.impianti : [];
  const impiantoPerTerreno = new Map();
  impianti.forEach((imp) => {
    const tid = testo(imp && imp.terrenoId);
    if (tid && imp && imp.id && !impiantoPerTerreno.has(tid)) impiantoPerTerreno.set(tid, imp);
  });
  const terreniConAnagrafica = new Set(impiantoPerTerreno.keys());
  const giaPresenti = new Set(
    (Array.isArray(opts.idsGiaPresenti) ? opts.idsGiaPresenti : [])
      .map((id) => testo(id))
      .filter(Boolean)
  );

  let terreni = [];
  try {
    terreni = (await getAllTerreni()) || [];
  } catch (_) {
    terreni = [];
  }

  const ctx = await caricaContestoFamiglia(opts);
  const candidati = terreni.filter((t) => t && t.id && famigliaColtura(t, ctx) === categoria);
  if (!candidati.length) return [];

  const tipoCache = new Map();
  const rows = [];
  const notaAnagrafica = categoria === 'frutteto'
    ? 'Manca l\'anagrafica del frutteto: puoi solo consultare. Crea l\'anagrafica se vuoi completare la scheda.'
    : 'Manca l\'anagrafica del vigneto: puoi solo consultare. Crea l\'anagrafica se vuoi completare la scheda.';

  for (const terreno of candidati) {
    const terrenoId = String(terreno.id);
    const impianto = impiantoPerTerreno.get(terrenoId) || null;
    const senzaAnagrafica = !terreniConAnagrafica.has(terrenoId);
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
      if (!lavoro || !lavoroAmmessoInVistaEseguita(lavoro, false)) continue;
      if (!stessoAnno(lavoro.dataInizio || lavoro.data, anno)) continue;
      if (lavoro.id && giaPresenti.has(String(lavoro.id))) continue;
      const cod = await opts.getCodiceCategoria(lavoro.tipoLavoro || '', tipoCache);
      if (cod !== filtroCategoria) continue;
      rows.push({
        source: 'lavoro',
        lavoroId: lavoro.id,
        attivitaId: null,
        data: dataDi(lavoro.dataInizio || lavoro.data),
        lavoroLabel: lavoro.tipoLavoro || lavoro.nome || lavoro.id,
        tipoLavoro: lavoro.tipoLavoro || '',
        categoria: cod || filtroCategoria,
        terrenoLabel,
        terrenoId: terreno.id,
        terrenoStato: terreno.stato || null,
        [idKey]: impianto ? impianto.id : '',
        solaLetturaSenzaAnagrafica: senzaAnagrafica,
        notaAnagraficaMancante: senzaAnagrafica ? notaAnagrafica : '',
        note: lavoro.note || '',
        prodottiUsatiTesto: lavoro.prodottiUsatiTesto || '',
        operatore: lavoro.operatore || lavoro.operaioId || lavoro.caposquadraId || '',
        superficieLavorata: lavoro.superficieTotaleLavorata != null
          ? lavoro.superficieTotaleLavorata
          : (lavoro.superficieLavorata != null ? lavoro.superficieLavorata : null),
        ...campiLavoroPerRigaRegistro(lavoro),
        macchinaId: lavoro.macchinaId || '',
        macchinaNome: lavoro.macchinaNome || '',
        trattamento: null
      });
    }

    for (const att of attivitaRaw) {
      if (!att) continue;
      if (!stessoAnno(att.data, anno)) continue;
      if (att.id && giaPresenti.has(String(att.id))) continue;
      const cod = await opts.getCodiceCategoria(att.tipoLavoro || '', tipoCache);
      if (cod !== filtroCategoria) continue;
      rows.push({
        source: 'attivita',
        lavoroId: null,
        attivitaId: att.id,
        data: dataDi(att.data),
        lavoroLabel: att.note || att.tipoLavoro || 'Attività',
        tipoLavoro: att.tipoLavoro || '',
        categoria: cod || filtroCategoria,
        terrenoLabel,
        terrenoId: terreno.id,
        terrenoStato: terreno.stato || null,
        [idKey]: impianto ? impianto.id : '',
        solaLetturaSenzaAnagrafica: senzaAnagrafica,
        notaAnagraficaMancante: senzaAnagrafica ? notaAnagrafica : '',
        note: att.note || '',
        operatore: att.operatore || att.userId || '',
        superficieLavorata: att.superficieTotaleLavorata != null
          ? att.superficieTotaleLavorata
          : (att.superficieLavorata != null ? att.superficieLavorata : null),
        miscelaPrevista: att.miscelaPrevista || null,
        superficieRipresaHa: att.superficieRipresaHa != null ? att.superficieRipresaHa : null,
        superficieTotaleLavorata: att.superficieTotaleLavorata != null ? att.superficieTotaleLavorata : null,
        macchinaId: att.macchinaId || '',
        macchinaNome: att.macchinaNome || '',
        trattamento: null
      });
    }
  }

  const viste = new Set();
  const uniche = [];
  rows.forEach((row) => {
    const chiave = chiaveRiga(row);
    if (chiave && viste.has(chiave)) return;
    if (chiave) viste.add(chiave);
    uniche.push(row);
  });

  uniche.sort((a, b) => (b.data.getTime ? b.data.getTime() : 0) - (a.data.getTime ? a.data.getTime() : 0));
  return allegaMovimentiLavoroAlleRighe(uniche, await caricaMovimentiUscitaRegistro());
}

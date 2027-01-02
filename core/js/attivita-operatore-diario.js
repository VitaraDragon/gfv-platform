/**
 * Operatore nel Diario per trattamenti e concimazioni (registro).
 * @module core/js/attivita-operatore-diario
 */

export function attivitaDiarioRichiedeOperatore(tipoLavoro) {
  const t = String(tipoLavoro || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return /trattament|concimaz/.test(t);
}

/**
 * @param {{
 *   tipoLavoro?: string,
 *   operatoreId?: string,
 *   operatoreNome?: string,
 *   utenteCorrenteId?: string,
 *   isNuovo?: boolean
 * }} opts
 */
export function campiOperatoreDiarioPerSalvataggio(opts) {
  const o = opts || {};
  const out = {};
  if (o.utenteCorrenteId) out.creatoDa = String(o.utenteCorrenteId);
  if (!attivitaDiarioRichiedeOperatore(o.tipoLavoro)) return out;
  if (o.operatoreId) out.operatoreId = String(o.operatoreId);
  if (o.operatoreNome) out.operatore = String(o.operatoreNome);
  return out;
}

export async function caricaPersoneAziendaPerDiario() {
  const { getDb, collection, query, getDocs, where } = await import('../services/firebase-service.js');
  const { getCurrentTenantId } = await import('../services/tenant-service.js');
  const db = getDb();
  const tenantId = getCurrentTenantId();
  if (!db || !tenantId) return [];
  const snap = await getDocs(query(collection(db, 'users'), where('tenantId', '==', tenantId)));
  const out = [];
  snap.forEach((item) => {
    const data = item.data() || {};
    if (data.stato && String(data.stato).toLowerCase() !== 'attivo') return;
    out.push({ id: item.id, ...data });
  });
  return out.sort((a, b) => nomePersona(a).localeCompare(nomePersona(b), 'it'));
}

export function nomePersona(persona) {
  if (!persona) return '';
  const nome = `${persona.nome || ''} ${persona.cognome || ''}`.trim();
  return nome || persona.displayName || persona.email || String(persona.id || '');
}

export function riempiTendinaOperatoreDiario(select, persone, valorePreferito) {
  if (!select) return;
  const scelto = String(valorePreferito || '');
  const righe = ['<option value="">-- Scegli chi ha fatto il lavoro --</option>'];
  (persone || []).forEach((p) => {
    if (!p || !p.id) return;
    righe.push('<option value="' + String(p.id).replace(/"/g, '') + '">' + escapeHtml(nomePersona(p)) + '</option>');
  });
  select.innerHTML = righe.join('');
  if (scelto && Array.from(select.options).some((o) => o.value === scelto)) {
    select.value = scelto;
  }
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function preparaCampoOperatoreDiario(attivita, utenteCorrenteId) {
  const select = document.getElementById('attivita-operatore');
  if (!select) return;
  let persone = [];
  try {
    persone = await caricaPersoneAziendaPerDiario();
  } catch (e) {
    persone = [];
  }
  const preferito = (attivita && (attivita.operatoreId || attivita.creatoDa)) || utenteCorrenteId || '';
  if (preferito && !(persone || []).some((p) => p && String(p.id) === String(preferito))) {
    const corrente = (typeof window !== 'undefined' && window.currentUserData) || {};
    persone = [{ id: preferito, nome: corrente.nome, cognome: corrente.cognome, displayName: corrente.displayName, email: corrente.email }, ...(persone || [])];
  }
  riempiTendinaOperatoreDiario(select, persone, preferito);
  aggiornaVisibilitaOperatoreDiario();
}

export function aggiornaVisibilitaOperatoreDiario() {
  const gruppo = document.getElementById('attivita-operatore-group');
  if (!gruppo) return;
  const tipoGer = document.getElementById('attivita-tipo-lavoro-gerarchico');
  const tipoPiatto = document.getElementById('attivita-tipo-lavoro');
  const tipo = (tipoGer && tipoGer.value) || (tipoPiatto && tipoPiatto.value) || '';
  const testoTipo = tipoGer && tipoGer.selectedIndex >= 0
    ? String(tipoGer.options[tipoGer.selectedIndex].textContent || tipo)
    : tipo;
  gruppo.style.display = attivitaDiarioRichiedeOperatore(tipo) || attivitaDiarioRichiedeOperatore(testoTipo)
    ? ''
    : 'none';
}

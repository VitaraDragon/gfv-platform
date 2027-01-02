/**
 * Messaggio fisso quando il piano è scaduto, e avvisi di pagamento per il titolare.
 */
import {
  MESSAGGIO_ABBONAMENTO_SCADUTO,
  elencoAvvisiPagamento
} from '../services/abbonamento-sola-lettura.js';

function inIframeIncorporato() {
  try {
    if (window.parent && window.parent !== window) return true;
    const sp = new URLSearchParams(window.location.search || '');
    if (sp.get('embed') === '1') return true;
  } catch (e) { /* ignore */ }
  return false;
}

function eTitolare() {
  try {
    const raw = sessionStorage.getItem('gfv_tony_utente_ruoli');
    const ruoli = raw ? JSON.parse(raw) : [];
    return (Array.isArray(ruoli) ? ruoli : []).some(function (r) {
      return String(r || '').toLowerCase().indexOf('amministratore') >= 0;
    });
  } catch (e) {
    return false;
  }
}

function urlAbbonamento() {
  const path = window.location.pathname || '';
  if (path.indexOf('/modules/') >= 0) return '../../core/admin/abbonamento-standalone.html';
  if (path.indexOf('/core/admin/') >= 0) return 'abbonamento-standalone.html';
  if (path.indexOf('/core/') >= 0) return 'admin/abbonamento-standalone.html';
  return 'core/admin/abbonamento-standalone.html';
}

function assicuraStile() {
  if (document.getElementById('gfv-abbonamento-scaduto-style')) return;
  const st = document.createElement('style');
  st.id = 'gfv-abbonamento-scaduto-style';
  st.textContent =
    '#gfv-abbonamento-scaduto,#gfv-avvisi-pagamento{padding:12px 16px;font:15px/1.4 system-ui,sans-serif}' +
    '#gfv-abbonamento-scaduto{background:#fff4e5;color:#5c3b00;border-bottom:2px solid #e0a100}' +
    '#gfv-avvisi-pagamento{background:#fdecea;color:#7a1f1f;border-bottom:2px solid #dc3545}' +
    '#gfv-abbonamento-scaduto a{margin-left:12px;font-weight:700;color:#1a4d2e}' +
    '@media print{#gfv-abbonamento-scaduto,#gfv-avvisi-pagamento{display:none!important}}';
  document.head.appendChild(st);
}

function mostra() {
  if (typeof document === 'undefined' || !document.body) return;
  if (inIframeIncorporato()) return;
  assicuraStile();
  const scaduto = window.__gfvAbbonamentoScaduto === true;
  let barra = document.getElementById('gfv-abbonamento-scaduto');
  if (scaduto) {
    if (!barra) {
      barra = document.createElement('div');
      barra.id = 'gfv-abbonamento-scaduto';
      barra.setAttribute('role', 'status');
      document.body.insertBefore(barra, document.body.firstChild);
    }
    const titolare = eTitolare();
    barra.textContent = MESSAGGIO_ABBONAMENTO_SCADUTO + ' ';
    if (titolare) {
      const link = document.createElement('a');
      link.href = urlAbbonamento();
      link.textContent = 'Rinnova';
      barra.appendChild(link);
    } else {
      const nota = document.createElement('span');
      nota.textContent = 'Chiedi al titolare di rinnovarlo.';
      barra.appendChild(nota);
    }
  } else if (barra) {
    barra.remove();
  }

  let avvisiEl = document.getElementById('gfv-avvisi-pagamento');
  const avvisi = eTitolare() ? elencoAvvisiPagamento(window.__gfvTenantAbbonamento || {}) : [];
  if (avvisi.length) {
    if (!avvisiEl) {
      avvisiEl = document.createElement('div');
      avvisiEl.id = 'gfv-avvisi-pagamento';
      avvisiEl.setAttribute('role', 'status');
      const dopo = document.getElementById('gfv-abbonamento-scaduto');
      if (dopo && dopo.nextSibling) document.body.insertBefore(avvisiEl, dopo.nextSibling);
      else document.body.insertBefore(avvisiEl, document.body.firstChild);
    }
    avvisiEl.textContent = avvisi.join(' ');
  } else if (avvisiEl) {
    avvisiEl.remove();
  }
}

export function avviaBannerAbbonamento() {
  if (typeof window === 'undefined') return;
  if (window.__gfvBannerAbbonamentoAvviato) {
    mostra();
    return;
  }
  window.__gfvBannerAbbonamentoAvviato = true;
  window.addEventListener('gfv-abbonamento-stato', mostra);
  if (document.body) mostra();
  else document.addEventListener('DOMContentLoaded', mostra);
}

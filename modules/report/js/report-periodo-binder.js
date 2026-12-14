/**
 * Binder DOM condiviso per Sintesi / Vigneto / Terreni (4 modalità + URL/storage).
 */
import {
  periodoBounds,
  periodoSerie,
  riempiSelectAnno
} from './report-periodo.js';
import {
  dateBoundsForCustomPrefill,
  hrefWithPeriodo,
  reportPeriodoStorageKey,
  resolvePeriodoStato,
  serializePeriodoToSearch,
  writePeriodoToStorage
} from './report-periodo-stato.js';
import { formatIsoDateToItalianShort } from '../../../core/js/date-format-it.js';

/**
 * @param {{
 *   pageId: string,
 *   els: {
 *     selMode: HTMLSelectElement,
 *     selYear: HTMLSelectElement,
 *     groupYear?: HTMLElement|null,
 *     groupFrom?: HTMLElement|null,
 *     groupTo?: HTMLElement|null,
 *     dateFrom?: HTMLInputElement|null,
 *     dateTo?: HTMLInputElement|null,
 *     periodLabel?: HTMLElement|null,
 *     dashboardLink?: HTMLAnchorElement|null
 *   },
 *   getAuthIds?: () => ({ tenantId?: string|null, uid?: string|null }),
 *   storage?: Storage|null,
 *   locationRef?: { search: string, pathname: string, hash: string },
 *   historyRef?: { replaceState: Function, state?: any },
 *   now?: Date,
 *   onPeriodChange?: () => void,
 *   formatLabel?: (bounds: {start:Date,end:Date,label:string}, serie: ReturnType<typeof periodoSerie>) => string
 * }} opts
 */
export function bindReportPeriodo(opts) {
  const pageId = opts.pageId;
  const els = opts.els;
  const storage = opts.storage !== undefined
    ? opts.storage
    : (typeof localStorage !== 'undefined' ? localStorage : null);
  const loc = opts.locationRef || (typeof location !== 'undefined' ? location : { search: '', pathname: '', hash: '' });
  const hist = opts.historyRef || (typeof history !== 'undefined' ? history : null);
  const getAuthIds = opts.getAuthIds || (() => ({}));
  let urlWasValid = false;
  let authApplied = false;
  let suppressChange = false;
  /**
   * true solo se c’è un periodo da URL, da storage, o dopo un cambio utente.
   * Default: i link (← Dashboard, dedicato, famiglia) restano senza parametri.
   */
  let sharePeriodo = false;
  /** Ultimo modo non-custom (per prefill Intervallo). */
  let lastNonCustom = { modo: 'agrarian', anno: null };

  function nowDate() {
    return opts.now instanceof Date ? opts.now : new Date();
  }

  function readStatoFromDom() {
    const modo = els.selMode.value || 'agrarian';
    if (modo === 'custom') {
      return {
        modo: 'custom',
        anno: null,
        da: els.dateFrom ? String(els.dateFrom.value || '') : '',
        a: els.dateTo ? String(els.dateTo.value || '') : ''
      };
    }
    return {
      modo,
      anno: Number(els.selYear.value) || null,
      da: '',
      a: ''
    };
  }

  function syncGroups() {
    const custom = els.selMode.value === 'custom';
    if (els.groupYear) els.groupYear.classList.toggle('hidden', custom);
    if (els.groupFrom) els.groupFrom.classList.toggle('hidden', !custom);
    if (els.groupTo) els.groupTo.classList.toggle('hidden', !custom);
  }

  function syncLabel() {
    if (!els.periodLabel) return;
    const stato = readStatoFromDom();
    const now = nowDate();
    const bounds = periodoBounds(pageId, stato, now);
    const serie = periodoSerie(pageId, stato, { n: 4, now });
    if (typeof opts.formatLabel === 'function') {
      els.periodLabel.textContent = opts.formatLabel(bounds, serie);
      return;
    }
    const head = serie[0];
    const corso = head && head.inCorso ? ' · in corso' : '';
    const isoDa = bounds.start instanceof Date && !Number.isNaN(bounds.start.getTime())
      ? formatIsoDateToItalianShort(
        `${bounds.start.getFullYear()}-${String(bounds.start.getMonth() + 1).padStart(2, '0')}-${String(bounds.start.getDate()).padStart(2, '0')}`
      )
      : '';
    const isoA = bounds.end instanceof Date && !Number.isNaN(bounds.end.getTime())
      ? formatIsoDateToItalianShort(
        `${bounds.end.getFullYear()}-${String(bounds.end.getMonth() + 1).padStart(2, '0')}-${String(bounds.end.getDate()).padStart(2, '0')}`
      )
      : '';
    const intervallo = isoDa && isoA ? ` (${isoDa} – ${isoA})` : '';
    const titolo = head ? head.label : (bounds.label || '');
    els.periodLabel.textContent = `${titolo}${intervallo}${corso}`;
  }

  function updateDashboardLink(stato) {
    if (!els.dashboardLink) return;
    els.dashboardLink.href = hrefWithPeriodo(
      './report-dashboard-standalone.html',
      sharePeriodo ? stato : null
    );
  }

  function persist(stato) {
    sharePeriodo = true;
    const ids = getAuthIds() || {};
    const key = reportPeriodoStorageKey(ids.tenantId, ids.uid);
    writePeriodoToStorage(key, stato, storage);
    if (hist && typeof hist.replaceState === 'function') {
      const q = serializePeriodoToSearch(stato, loc.search || '');
      const url = `${loc.pathname || ''}${q ? `?${q}` : ''}${loc.hash || ''}`;
      try {
        hist.replaceState(hist.state || {}, '', url);
      } catch (_) {
        /* ignore */
      }
    }
    updateDashboardLink(stato);
  }

  function applyStatoToDom(stato) {
    const now = nowDate();
    suppressChange = true;
    els.selMode.value = stato.modo;
    if (stato.modo === 'custom') {
      if (els.dateFrom) els.dateFrom.value = stato.da || '';
      if (els.dateTo) els.dateTo.value = stato.a || '';
    } else {
      riempiSelectAnno({ pageId, selMode: els.selMode, selYear: els.selYear, now });
      if (stato.anno != null) els.selYear.value = String(stato.anno);
      lastNonCustom = { modo: stato.modo, anno: Number(els.selYear.value) || stato.anno };
    }
    syncGroups();
    suppressChange = false;
  }

  function onUserChange(fromModeSwitch) {
    if (suppressChange) return;
    const now = nowDate();
    if (fromModeSwitch) {
      const modo = els.selMode.value;
      if (modo === 'custom') {
        const base = {
          modo: lastNonCustom.modo || 'agrarian',
          anno: lastNonCustom.anno != null ? lastNonCustom.anno : (Number(els.selYear.value) || null),
          da: '',
          a: ''
        };
        const pre = dateBoundsForCustomPrefill(pageId, base, now);
        if (els.dateFrom) els.dateFrom.value = pre.da;
        if (els.dateTo) els.dateTo.value = pre.a;
      } else {
        riempiSelectAnno({ pageId, selMode: els.selMode, selYear: els.selYear, now });
        lastNonCustom = { modo, anno: Number(els.selYear.value) || null };
      }
      syncGroups();
    } else if (els.selMode.value !== 'custom') {
      lastNonCustom = {
        modo: els.selMode.value,
        anno: Number(els.selYear.value) || null
      };
    }
    const stato = readStatoFromDom();
    persist(stato);
    syncLabel();
    if (typeof opts.onPeriodChange === 'function') opts.onPeriodChange();
  }

  const now0 = nowDate();
  const urlResolved = resolvePeriodoStato({
    pageId,
    search: loc.search || '',
    now: now0,
    allowStorage: false
  });
  urlWasValid = urlResolved.source === 'url';

  if (urlWasValid) {
    applyStatoToDom(urlResolved.stato);
    persist(readStatoFromDom());
  } else {
    els.selMode.value = 'agrarian';
    riempiSelectAnno({ pageId, selMode: els.selMode, selYear: els.selYear, now: now0 });
    lastNonCustom = { modo: 'agrarian', anno: Number(els.selYear.value) || null };
    syncGroups();
    updateDashboardLink(readStatoFromDom());
  }
  syncLabel();

  els.selMode.addEventListener('change', () => onUserChange(true));
  els.selYear.addEventListener('change', () => onUserChange(false));
  if (els.dateFrom) els.dateFrom.addEventListener('change', () => onUserChange(false));
  if (els.dateTo) els.dateTo.addEventListener('change', () => onUserChange(false));

  return {
    readStato: readStatoFromDom,
    /**
     * Stato da appendere ai link (Dashboard / dedicato / famiglia).
     * null se il periodo è solo il default (nessuna scelta utente).
     */
    statoPerLink() {
      return sharePeriodo ? readStatoFromDom() : null;
    },
    syncLabel,
    syncGroups,
    /**
     * Dopo auth: se URL non valido, applica localStorage prima del primo refresh.
     * @returns {boolean} true se ha applicato lo storage
     */
    applyStorageAfterAuth() {
      if (authApplied) return false;
      authApplied = true;
      if (urlWasValid) {
        // URL valido già persistito all'init; riallinea storage ora che tenant/uid ci sono
        persist(readStatoFromDom());
        return false;
      }
      const ids = getAuthIds() || {};
      const now = nowDate();
      const resolved = resolvePeriodoStato({
        pageId,
        search: '',
        storage,
        tenantId: ids.tenantId,
        uid: ids.uid,
        now,
        allowStorage: true
      });
      if (resolved.source !== 'storage') {
        // Default: niente storage, replaceState, né parametri su ← Dashboard
        updateDashboardLink(null);
        return false;
      }
      applyStatoToDom(resolved.stato);
      persist(resolved.stato);
      syncLabel();
      return true;
    },
    fillYearSelect() {
      riempiSelectAnno({ pageId, selMode: els.selMode, selYear: els.selYear, now: nowDate() });
    }
  };
}

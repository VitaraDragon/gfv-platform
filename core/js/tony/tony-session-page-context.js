/**
 * Contesto pagina nella sessione Tony: i briefing proattivi restano legati al pathname.
 * I turni reali della conversazione si conservano sempre.
 * @module core/js/tony/tony-session-page-context
 */

/**
 * @param {object|null|undefined} msg
 * @returns {string}
 */
export function testoTurnoChat(msg) {
  if (!msg) return '';
  if (msg.parts && msg.parts[0] && msg.parts[0].text != null) {
    return String(msg.parts[0].text || '').trim();
  }
  if (msg.text != null) return String(msg.text || '').trim();
  return '';
}

/**
 * Briefing hub/pagina: flag esplicito oppure testo legacy «Qui in …».
 * @param {object|null|undefined} msg
 * @returns {boolean}
 */
export function isMessaggioProattivoHubOPagina(msg) {
  if (!msg || typeof msg !== 'object') return false;
  if (msg.proactiveHub === true || msg.proactivePage === true) return true;
  const role = String(msg.role || '');
  if (role === 'user') return false;
  return /^\s*qui in\s+/i.test(testoTurnoChat(msg));
}

/**
 * @param {object} msg
 * @param {string} pathname
 * @returns {object}
 */
export function marcaMessaggioProattivo(msg, pathname) {
  const base = msg && typeof msg === 'object' ? Object.assign({}, msg) : { role: 'model', parts: [{ text: '' }] };
  base.proactiveHub = true;
  base.sourcePath = String(pathname || base.sourcePath || '');
  return base;
}

/**
 * In salvataggio marca i proattivi ancora senza pathname (retrocompatibilità di sessione).
 * @param {object[]} history
 * @param {string} pathname
 * @returns {object[]}
 */
export function marcaChatHistoryProattivi(history, pathname) {
  const list = Array.isArray(history) ? history : [];
  const path = String(pathname || '');
  return list.map(function (msg) {
    if (!isMessaggioProattivoHubOPagina(msg)) return msg;
    if (msg.proactiveHub === true && msg.sourcePath) return msg;
    return marcaMessaggioProattivo(msg, msg.sourcePath || path);
  });
}

/**
 * Al cambio pagina toglie i briefing proattivi di altre path.
 * @param {object[]} history
 * @param {string} lastPath
 * @param {string} currentPath
 * @returns {object[]}
 */
export function filtraProattiviAltrePagine(history, lastPath, currentPath) {
  const list = Array.isArray(history) ? history : [];
  const from = String(lastPath || '');
  const to = String(currentPath || '');
  if (!from || from === to) return list.slice();
  return list.filter(function (msg) {
    if (!isMessaggioProattivoHubOPagina(msg)) return true;
    const src = String((msg && msg.sourcePath) || from);
    return src === to;
  });
}

/**
 * I briefing scartati o di altre pagine non contano come risposta già data.
 * @param {object[]} history
 * @param {string} currentPath
 * @returns {boolean}
 */
export function chatHistoryHaRispostaReale(history, currentPath) {
  const list = Array.isArray(history) ? history : [];
  const path = String(currentPath || '');
  for (let i = 0; i < list.length; i++) {
    const entry = list[i];
    if (!entry) continue;
    if (isMessaggioProattivoHubOPagina(entry)) {
      const src = String(entry.sourcePath || '');
      if (!src || (path && src !== path)) continue;
    }
    const role = entry.role;
    if (role === 'model' || role === 'assistant' || role === 'tony') return true;
  }
  return false;
}

/**
 * Home / dashboard principale: non è un hub di modulo.
 * @param {string} pathname
 * @returns {boolean}
 */
export function isPaginaNonHubModulo(pathname) {
  const p = String(pathname || '')
    .toLowerCase()
    .replace(/\\/g, '/');
  return /(?:^|\/)dashboard-standalone(?:\.html)?(?:[?#]|$)/.test(p);
}

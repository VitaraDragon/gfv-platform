/**
 * PR C: fix app dopo il ritest del 29/12 (mappa, decimali, Tony, statistiche,
 * scritture all'apertura, listener Firestore, ritocchi).
 * @vitest-environment node
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatHaIt, formatEuroIt, formatDecimaleIt } from '../shared/js/formato-quantita.js';
import { pulisciTestoPerVoce, normalizeItalianDecimalsForTTS } from '../core/js/tony/voice.js';
import { tryDashboardLavoriOreOggiReply } from '../core/js/tony/tony-dashboard-lavori-ore-oggi.js';
import { puoSegnareZona } from '../core/services/zone-lavorate-permessi.js';
import { hasUsableTerrenoPolygon } from '../core/js/zona-lavorata-slice.js';

const root = process.cwd();
const read = (rel) => readFileSync(join(root, rel), 'utf8');

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(js|html)$/.test(name)) out.push(full);
  }
  return out;
}

function bloccoCss(html, selettore) {
  const idx = html.indexOf(selettore);
  expect(idx).toBeGreaterThan(-1);
  const open = html.indexOf('{', idx);
  const close = html.indexOf('}', open);
  return html.slice(open, close + 1);
}

const PERIMETRO = [
  { lat: 45.1, lng: 9.1 },
  { lat: 45.1, lng: 9.2 },
  { lat: 45.2, lng: 9.2 },
  { lat: 45.2, lng: 9.1 }
];

describe('1. mappa e zone lavorate', () => {
  const html = read('core/admin/lavori-caposquadra-standalone.html');

  it('mette .map-container in colonna e i controlli nel flusso, senza overlay', () => {
    const container = bloccoCss(html, '.map-container {');
    expect(container).toContain('display: flex');
    expect(container).toContain('flex-direction: column');
    const fullscreen = bloccoCss(html, 'body.embed-mobile.map-fullscreen #zona-modal .map-container');
    expect(fullscreen).toContain('flex-direction: column');
    const controls = bloccoCss(html, 'body.embed-mobile.map-fullscreen #zona-modal .map-controls');
    expect(controls).toContain('position: relative');
    expect(controls).not.toMatch(/position:\s*absolute/);
    const slice = bloccoCss(html, 'body.embed-mobile.map-fullscreen #zona-modal #zona-slice-status.active');
    expect(slice).toContain('position: relative');
    expect(slice).not.toMatch(/position:\s*absolute/);
  });

  it('non ridipinge di azzurro Traccia Segmento quando è disabilitato', () => {
    expect(html).toContain('if (btnDraw.disabled)');
    expect(html).toMatch(/if \(btnDraw\.disabled\) \{\s*btnDraw\.style\.background = '';/s);
    const css = read('core/styles/responsive-standalone.css');
    expect(css).toMatch(/\.btn:disabled,\s*button:disabled\s*\{[^}]*cursor:\s*not-allowed/s);
  });

  it('nasconde la nota della mappa quando il terreno non ha perimetro', () => {
    expect(html).toContain("footnoteBlocco.style.display = senza ? 'none' : 'block'");
    expect(html).toContain('if (senzaPerimetro)');
    expect(html).toContain("footnote.style.display = 'none'");
  });

  it('non ripete con un avviso quello che dice già lo stato della zona', () => {
    expect(html).not.toMatch(/toggleZonaDrawMode[\s\S]{0,400}showAlert\('Tocca inizio e fine/);
    expect(html).toContain('Tocca il punto di inizio sul terreno');
  });

  it('carica Google Maps in italiano su tutti i punti', () => {
    const files = ['core', 'modules', 'shared'].flatMap((dir) => walk(join(root, dir), []));
    const loads = [];
    for (const file of files) {
      const src = readFileSync(file, 'utf8');
      if (!src.includes('maps.googleapis.com/maps/api/js')) continue;
      loads.push(file);
      expect(src, file).toMatch(/language=it/);
      expect(src, file).toMatch(/region=IT/);
    }
    expect(loads.length).toBeGreaterThanOrEqual(5);
  });

  it('un lavoro su terreno cliente con perimetro permette di segnare le zone al caposquadra e all\'operaio autonomo', () => {
    const terrenoCliente = { id: 'tc1', clienteId: 'cli-1', polygonCoords: PERIMETRO };
    expect(hasUsableTerrenoPolygon(terrenoCliente.polygonCoords)).toBe(true);
    expect(puoSegnareZona(
      { caposquadraId: 'capo-1', terrenoId: terrenoCliente.id, clienteId: terrenoCliente.clienteId },
      { uid: 'capo-1', ruoli: ['caposquadra'] }
    )).toBe(true);
    expect(puoSegnareZona(
      { operaioId: 'op-1', terrenoId: terrenoCliente.id, clienteId: terrenoCliente.clienteId },
      { uid: 'op-1', ruoli: ['operaio'] }
    )).toBe(true);
    expect(html).not.toMatch(/clienteId[\s\S]{0,80}btn-draw/);
    expect(html).toContain('terreniMap.set(doc.id, { id: doc.id, ...doc.data() })');
  });

  it('un terreno cliente senza perimetro ha lo stesso blocco dei terreni aziendali', () => {
    const senza = { id: 'tc2', clienteId: 'cli-1', polygonCoords: [] };
    const aziendaleSenza = { id: 'ta2', polygonCoords: [] };
    expect(hasUsableTerrenoPolygon(senza.polygonCoords)).toBe(false);
    expect(hasUsableTerrenoPolygon(aziendaleSenza.polygonCoords)).toBe(false);
    expect(html).toContain('function applicaBloccoTerrenoSenzaPerimetro()');
    expect(html).toContain("['btn-draw', 'btn-zona-toggle-mode', 'btn-close-segment', 'btn-save-zona', 'btn-save-zona-another', 'btn-save-zona-close']");
    expect(html).not.toMatch(/if\s*\(.*clienteId.*\)\s*\{[^}]*applicaBloccoTerrenoSenzaPerimetro/);
  });
});

describe('2. decimali italiani nel testo mostrato', () => {
  it('formatta ettari, euro e decimali con la virgola', () => {
    expect(formatHaIt(1.85)).toBe('1,85');
    expect(formatEuroIt(163.96)).toBe('163,96');
    expect(formatDecimaleIt(1234.5, 2)).toBe('1.234,50');
  });

  it('il Dettaglio lavoro usa formatHaIt e non lascia 1.85 ha', () => {
    const html = read('core/admin/lavori-caposquadra-standalone.html');
    expect(html).toContain("Totale: ${formatHaIt(superficieTotale) || '0,00'} ha");
    expect(html).not.toMatch(/Totale:\s*\$\{[^}]*toFixed/);
  });

  it('trattamenti, hub e dashboard delle colture usano i formattatori italiani', () => {
    expect(read('shared/js/trattamenti-coltura-page.js')).toContain('formatEuroIt(totale)');
    expect(read('modules/vigneto/js/vigneti-page.js')).toContain('formatEuroIt');
    expect(read('modules/orticole/js/orticole-hub-page.js')).toContain('formatHaIt(p.ettari)');
    expect(read('modules/seminativo/js/seminativo-hub-page.js')).toContain('formatHaIt(p.ettari)');
    expect(read('modules/vigneto/js/vigneto-dashboard-page.js')).toContain('formatEuroIt');
    expect(read('modules/frutteto/js/frutteto-dashboard-page.js')).toContain('formatEuroIt');
    expect(read('modules/vigneto/js/calcolo-materiali-page.js')).toContain('formatHaIt(p.superficieNettaImpianto');
    expect(read('modules/vigneto/js/calcolo-materiali-page.js')).not.toMatch(/superficieNettaImpianto \|\| 0\)\.toFixed/);
    expect(read('modules/frutteto/services/lavori-frutteto-service.js')).toContain('formatEuroIt(importo)');
  });
});

describe('3. Tony lato app', () => {
  it('legge 163,96 kg come 163 virgola 96 chilogrammi e lascia intatte date e versioni', () => {
    expect(pulisciTestoPerVoce('163,96 kg')).toMatch(/163 virgola 96 chilogrammi/);
    expect(normalizeItalianDecimalsForTTS('163,96 chilogrammi')).toBe('163 virgola 96 chilogrammi');
    expect(pulisciTestoPerVoce('Il 1/10/2026.')).toContain('1/10/2026');
    expect(pulisciTestoPerVoce('Dalle 1:30 alle 3.')).toContain('1:30');
    expect(normalizeItalianDecimalsForTTS('versione 1.2.3')).toBe('versione 1.2.3');
  });

  it('conta i sospesi per assenza solo da in_standby', async () => {
    const src = read('core/js/tony/tony-dashboard-lavori-ore-oggi.js');
    expect(src).toContain("if (stato === 'in_standby') return 'assenza'");
    expect(src).not.toContain('causa.includes("assenza")');
    const reply = await tryDashboardLavoriOreOggiReply('Quanti lavori e quante ore risultano oggi?', {
      isDashboard: true,
      briefing: { lavoriOggiAperti: 0, lavoriOggiSospesi: 1, lavoriOggiCompletati: 0 },
      tenantId: 't1',
      now: new Date(2026, 11, 25),
      leggiLavori: async () => ([
        { stato: 'in_corso', dataInizio: '2026-12-25' },
        { stato: 'in_standby', dataInizio: '2026-12-25', sospensioneCausa: 'altro' }
      ]),
      leggiRigheOre: async () => []
    });
    expect(reply.handled).toBe(true);
    expect(reply.text).toMatch(/sospeso per assenza/);
  });

  it('nella frase dei giorni precedenti separa sospesi e rinviati', async () => {
    const reply = await tryDashboardLavoriOreOggiReply('Quanti lavori e quante ore risultano oggi?', {
      isDashboard: true,
      briefing: { lavoriOggiAperti: 0, lavoriOggiSospesi: 0, lavoriOggiCompletati: 0 },
      tenantId: 't1',
      now: new Date(2026, 11, 25),
      leggiLavori: async () => ([
        { stato: 'sospeso', dataInizio: '2026-12-20' },
        { stato: 'rinviato', dataInizio: '2026-12-18' }
      ]),
      leggiRigheOre: async () => []
    });
    expect(reply.handled).toBe(true);
    expect(reply.text).toMatch(/sospeso dei giorni precedenti/);
    expect(reply.text).toMatch(/rinviato dei giorni precedenti/);
    expect(reply.text).not.toMatch(/2 lavori sospesi dei giorni precedenti/);
  });

  it('alla ripresa cancella standbyCausa', () => {
    const src = read('core/services/lavoro-standby-assenza-service.js');
    expect(src).toContain('standbyCausa: deleteField()');
  });
});

describe('4. statistiche', () => {
  it('aggiorna subito i sottotitoli del periodo e mette Caricamento sui KPI', () => {
    const src = read('core/js/statistiche-controller.js');
    expect(src).toMatch(/function setPanoramicaKpiLoading\(dataDa, dataA\) \{\s*aggiornaSottotitoliPeriodoPanoramica/s);
    expect(src).toContain("el.textContent = 'Caricamento…'");
    for (const file of [
      'core/js/statistiche-manodopera-section.js',
      'core/js/statistiche-vigneto-section.js',
      'core/js/statistiche-frutteto-section.js',
      'core/js/statistiche-orticole-section.js',
      'core/js/statistiche-seminativo-section.js',
      'core/js/statistiche-magazzino-section.js',
      'core/js/statistiche-conto-terzi-section.js'
    ]) {
      expect(read(file), file).toContain("'Caricamento…'");
    }
  });

  it('avvia initAppWrapper in parallelo ai moduli', () => {
    const html = read('core/statistiche-standalone.html');
    expect(html).toContain('initAppEarly = initAppWrapper()');
    expect(html).toContain('Promise.allSettled([initAppEarly || initAppWrapper()])');
  });
});

describe('5. nessuna scrittura quando si apre una pagina', () => {
  it('loadLavori non riallinea le macchine', () => {
    const src = read('core/admin/js/gestione-lavori-controller.js');
    const start = src.indexOf('export async function loadLavori');
    const end = src.indexOf('export async function initializeCategorieLavori');
    const body = src.slice(start, end);
    expect(body).not.toContain('correggiMacchineLavoriCompletati(');
    expect(body).not.toContain('correggiMacchineLavoriSospesiOStandby');
  });

  it('il Diario non libera le macchine solo perché si apre la pagina', () => {
    const html = read('core/attivita-standalone.html');
    expect(html).toMatch(/null,\s*renderAttivita,\s*showAlertUtil/s);
    const controller = read('core/js/attivita-controller.js');
    const start = controller.indexOf('export async function loadAttivita');
    const end = controller.indexOf('export function lavoriDiarioContoTerziVisibili');
    expect(controller.slice(start, end)).not.toContain('liberaMacchineCallback(');
  });

  it('sospeso e rinviato liberano le macchine, con pulsante esplicito in Parco Macchine', () => {
    const events = read('core/admin/js/gestione-lavori-events.js');
    expect(events).toContain("const statiCheLiberanoMacchine = ['completato', 'completato_da_approvare', 'annullato', 'in_standby', 'sospeso', 'rinviato']");
    const macchine = read('core/admin/gestione-macchine-standalone.html');
    expect(macchine).toContain('Libera le macchine dei lavori fermi');
    expect(macchine).toContain('correggiMacchineLavoriCompletatiModule');
  });
});

describe('6. connessione Firestore', () => {
  it('salva la chiusura dei listener e li chiude su pagehide', () => {
    const validazione = read('core/admin/validazione-ore-standalone.html');
    expect(validazione).toContain('let lavoriUnsubscribe = null');
    expect(validazione).toContain("window.addEventListener('pagehide', chiudiListenerLavori)");
    expect(read('core/admin/gestione-macchine-standalone.html')).toContain("window.addEventListener('pagehide', chiudiListenerMacchine)");
    expect(read('core/admin/gestione-guasti-standalone.html')).toContain("window.addEventListener('pagehide'");
    expect(read('core/admin/segnalazione-guasti-standalone.html')).toContain("window.addEventListener('pagehide'");
    expect(read('modules/macchine/views/guasti-list-standalone.html')).toContain("window.addEventListener('pagehide', chiudiListenerGuasti)");
  });

  it('il boot mobile delle statistiche ha timeout di 15 secondi e un messaggio chiaro', () => {
    const html = read('core/mobile/statistiche-lavoratore-standalone.html');
    expect(html).toContain('}, 15000)');
    expect(html).toContain("mostraErroreStats('Non riesco a caricare le tue ore. Riprova.')");
    expect(html).toContain('avvisaStatsFallite()');
  });
});

describe('7. ritocchi', () => {
  it('mostra le date delle assenze in GG/MM/AAAA', () => {
    expect(read('core/admin/js/gestione-lavori-assenze-ui.js')).toContain('formatIsoDateToItalianShort');
    expect(read('core/js/impegni-assenze-banner.js')).toContain('formatIsoDateToItalianShort');
  });

  it('nelle scritte di campo dice Titolare al posto di Manager', () => {
    expect(read('core/config/field-ui-i18n.js')).toContain('it: "Titolare"');
    expect(read('core/config/field-ui-i18n.js')).toContain('Avvisa il titolare');
    expect(read('core/admin/lavori-caposquadra-standalone.html')).toContain('I lavori assegnati dal titolare appariranno qui');
    expect(read('core/admin/lavori-caposquadra-standalone.html')).not.toMatch(/dal manager|al manager|del manager|Il manager/);
    expect(read('core/mobile/field-workspace-standalone.html')).toContain('Avvisa il titolare');
    expect(read('core/services/ore-operai-logic.js')).toContain("chi === 'manager' ? 'il titolare'");
    expect(read('core/services/zone-lavorate-permessi.js')).toContain('o il titolare');
  });
});

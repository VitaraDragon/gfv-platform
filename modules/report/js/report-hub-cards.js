/**
 * Card dell’hub Report in base ai moduli attivi (funzione pura, testabile).
 * @module modules/report/js/report-hub-cards
 */

/**
 * @param {Iterable<string>|Set<string>|Array<string>} activeModules
 * @returns {Array<{ id: string, title: string, desc: string, href: string, icon: string, featured?: boolean, soon?: boolean }>}
 */
export function buildReportSectionCards(activeModules) {
  const mods = new Set(
    [...(activeModules || [])].map((m) => String(m || '').toLowerCase())
  );

  /** @type {Array<{ id: string, title: string, desc: string, href: string, icon: string, featured?: boolean, soon?: boolean }>} */
  const rows = [];

  rows.push({
    id: 'terreni',
    title: 'Terreni',
    desc: 'Produzione, resa, ricavi dal registro, costi e margine per terreno, per campagna (set–ago), con export Excel.',
    href: './report-terreni-standalone.html',
    icon: '🗺️',
    featured: true
  });

  if (mods.has('vigneto')) {
    rows.push({
      id: 'vigneto',
      title: 'Vigneto',
      desc: 'Produzione, resa, ricavi dal registro, costi e margine per vigneto, con confronto fra annate e export Excel.',
      href: './report-standalone.html',
      icon: '🍇'
    });
  }
  if (mods.has('frutteto')) {
    rows.push({
      id: 'frutteto',
      title: 'Frutteto',
      desc: 'Produzione, resa, scarto, costi e ricavi dal registro per frutteto, con export Excel.',
      href: './report-frutteto-standalone.html',
      icon: '🌳'
    });
  }
  if (mods.has('magazzino')) {
    rows.push({
      id: 'magazzino',
      title: 'Magazzino',
      desc: 'Entrate, uscite, giacenze e valore per prodotto, con export Excel.',
      href: './report-magazzino-standalone.html',
      icon: '📦'
    });
  }
  if (mods.has('manodopera')) {
    rows.push({
      id: 'manodopera',
      title: 'Manodopera',
      desc: 'Ore e costi per operaio, squadra e terreno, con export Excel.',
      href: './report-manodopera-standalone.html',
      icon: '👷'
    });
  }
  if (mods.has('parcomacchine') || mods.has('parco-macchine')) {
    rows.push({
      id: 'macchine',
      title: 'Macchine',
      desc: 'Ore, costi, carburante e guasti per mezzo, con export Excel.',
      href: './report-macchine-standalone.html',
      icon: '🚜'
    });
  }
  if (mods.has('contoterzi')) {
    rows.push({
      id: 'contoTerzi',
      title: 'Conto terzi',
      desc: 'Ricavi, costi e margine per cliente (lavori e preventivi), con export Excel.',
      href: './report-conto-terzi-standalone.html',
      icon: '💼'
    });
  }

  rows.push({
    id: 'sintesi',
    title: 'Sintesi',
    desc: 'Ricavi dal registro, costi e margine per area, con confronto fra annate e export Excel.',
    href: './report-sintesi-standalone.html',
    icon: '📈'
  });
  rows.push({
    id: 'economici',
    title: 'Economici',
    desc: 'Costi per terreno e coltura (manodopera, macchine, prodotti) con export Excel.',
    href: './report-economici-standalone.html',
    icon: '💶'
  });

  return rows;
}

export default { buildReportSectionCards };

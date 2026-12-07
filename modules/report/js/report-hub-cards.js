/**
 * Card dell’hub Report in base ai moduli attivi (funzione pura, testabile).
 * @module modules/report/js/report-hub-cards
 */

import { hrefWithPeriodo } from './report-periodo-stato.js';

/**
 * @param {Iterable<string>|Set<string>|Array<string>} activeModules
 * @param {{ periodo?: { modo?: string, anno?: number|null, da?: string, a?: string }|null }} [opts]
 * @returns {Array<{ id: string, title: string, desc: string, href: string, icon: string, featured?: boolean, soon?: boolean }>}
 */
export function buildReportSectionCards(activeModules, opts = {}) {
  const mods = new Set(
    [...(activeModules || [])].map((m) => String(m || '').toLowerCase())
  );
  const periodo = opts && opts.periodo ? opts.periodo : null;
  const withP = (href) => hrefWithPeriodo(href, periodo);

  /** @type {Array<{ id: string, title: string, desc: string, href: string, icon: string, featured?: boolean, soon?: boolean }>} */
  const rows = [];

  rows.push({
    id: 'terreni',
    title: 'Terreni',
    desc: 'Produzione, resa, ricavi dal registro, costi e margine per terreno, con confronto fra periodi e export Excel.',
    href: withP('./report-terreni-standalone.html'),
    icon: '🗺️',
    featured: true
  });

  if (mods.has('vigneto')) {
    rows.push({
      id: 'vigneto',
      title: 'Vigneto',
      desc: 'Produzione, resa, ricavi dal registro, costi e margine per vigneto, con confronto fra periodi e export Excel.',
      href: withP('./report-standalone.html'),
      icon: '🍇'
    });
  }
  if (mods.has('frutteto')) {
    rows.push({
      id: 'frutteto',
      title: 'Frutteto',
      desc: 'Produzione, resa, scarto, costi e ricavi dal registro per frutteto, con export Excel.',
      href: withP('./report-frutteto-standalone.html'),
      icon: '🌳'
    });
  }
  if (mods.has('magazzino')) {
    rows.push({
      id: 'magazzino',
      title: 'Magazzino',
      desc: 'Entrate, uscite, giacenze e valore per prodotto, con export Excel.',
      href: withP('./report-magazzino-standalone.html'),
      icon: '📦'
    });
  }
  if (mods.has('manodopera')) {
    rows.push({
      id: 'manodopera',
      title: 'Manodopera',
      desc: 'Ore e costi per operaio, squadra e terreno, con export Excel.',
      href: withP('./report-manodopera-standalone.html'),
      icon: '👷'
    });
  }
  if (mods.has('parcomacchine') || mods.has('parco-macchine')) {
    rows.push({
      id: 'macchine',
      title: 'Macchine',
      desc: 'Ore, costi, carburante e guasti per mezzo, con export Excel.',
      href: withP('./report-macchine-standalone.html'),
      icon: '🚜'
    });
  }
  if (mods.has('contoterzi')) {
    rows.push({
      id: 'contoTerzi',
      title: 'Conto terzi',
      desc: 'Ricavi, costi e margine per cliente (lavori e preventivi), con export Excel.',
      href: withP('./report-conto-terzi-standalone.html'),
      icon: '💼'
    });
  }

  rows.push({
    id: 'sintesi',
    title: 'Sintesi',
    desc: 'Ricavi dal registro, costi e margine per area, con confronto fra periodi e export Excel.',
    href: withP('./report-sintesi-standalone.html'),
    icon: '📈'
  });
  rows.push({
    id: 'economici',
    title: 'Economici',
    desc: 'Costi per terreno e coltura (manodopera, macchine, prodotti) con export Excel.',
    href: withP('./report-economici-standalone.html'),
    icon: '💶'
  });

  return rows;
}

export default { buildReportSectionCards };

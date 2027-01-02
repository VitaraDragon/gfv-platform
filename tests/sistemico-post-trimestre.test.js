/**
 * Fix sistemico post simulazione trimestrale (ott–dic 2026).
 * Test mirati, senza emulatore.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { statoRipristinoMezzoDaGuastiResidui } from '../core/services/guasto-ripristino.js';
import { mostraRiprendiLavoro } from '../core/services/lavoro-ripresa-guasto.js';
import {
  calcolaProgressoSuperficieLavoro,
  lavoroRaggiungeCentoPerCentoUi,
  percentualeArrotondataComeUi
} from '../core/services/lavoro-ripresa-criteri.js';
import { calcolaStatoProgresso } from '../core/admin/js/gestione-lavori-utils.js';
import { oraInPeriodoReport } from '../modules/report/services/report-labour-ore-periodo.js';
import {
  buildScadenze,
  scadenzeEntro30Giorni,
  testoConteggioScadenzeEntro30
} from '../modules/parco-macchine/services/scadenze-macchine-utils.js';
import {
  tipoLavoroConMiscela,
  tipoLavoroConSeme,
  tipoLavoroETrattamento,
  tipoLavoroMostraProdotti
} from '../shared/js/registro-trattamenti-lavoro.js';
import { MOTIVI_SENZA_AVVISO } from '../core/services/scarico-magazzino-avviso.js';
import { righeExportRegistroUe } from '../modules/trattamenti/services/registro-unico-export.js';
import {
  superficieRealeLavoro,
  righeTrattamentoDaMiscela
} from '../shared/js/registro-trattamenti.js';
import { htmlRiferimentiEtichettaRiga } from '../shared/js/registro-trattamenti-form.js';

const require = createRequire(import.meta.url);
const { buildSummaryScadenze } = require('../functions/tony-summary-scadenze.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('guasto-ripristino', () => {
  it('statoPrima in_uso + impegnato false → disponibile; impegnato true → in_uso', () => {
    expect(statoRipristinoMezzoDaGuastiResidui({
      statoAttuale: 'guasto',
      statoPrima: 'in_uso',
      guasti: [],
      mezzoId: 'm1',
      impegnato: false
    })).toMatchObject({ scrivi: true, stato: 'disponibile' });
    expect(statoRipristinoMezzoDaGuastiResidui({
      statoAttuale: 'guasto',
      statoPrima: 'in_uso',
      guasti: [],
      mezzoId: 'm1',
      impegnato: true
    })).toMatchObject({ scrivi: true, stato: 'in_uso' });
  });
});

describe('lavoro-ripresa-guasto', () => {
  const guastoChiuso = { lavoroId: 'L1', stato: 'risolto' };
  const sospeso = {
    id: 'L1',
    stato: 'sospeso',
    sospensioneCausa: 'Guasto macchina grave'
  };

  it('mostraRiprendiLavoro è false su lavoro completato o con ripresa già creata', () => {
    expect(mostraRiprendiLavoro(guastoChiuso, { ...sospeso, stato: 'completato' })).toBe(false);
    expect(mostraRiprendiLavoro(guastoChiuso, sospeso, [
      sospeso,
      { id: 'L2', stato: 'assegnato', ripresaDaLavoroId: 'L1' }
    ])).toBe(false);
    expect(mostraRiprendiLavoro(guastoChiuso, { ...sospeso, ripresaLavoroId: 'L2' })).toBe(false);
  });
});

describe('report-labour-ore-periodo', () => {
  it('lavoro con dataInizio a dicembre e ora.data a novembre entra nel filtro 01/11–30/11', () => {
    const src = readFileSync(path.join(root, 'modules/report/services/report-labour-shared.js'), 'utf8');
    const blocco = src.slice(src.indexOf('if (startedOnOrBeforeEnd)'), src.indexOf('const whereClause'));
    expect(blocco).toContain("getCollectionData('lavori', { tenantId })");
    expect(blocco).not.toContain('dataInizio');
    const lavoroDicembre = { id: 'lav-dic', dataInizio: '2026-12-05', terrenoId: 't1' };
    expect(lavoroDicembre.dataInizio > '2026-11-30').toBe(true);
    expect(oraInPeriodoReport(
      { stato: 'validate', oreNette: 4, data: '2026-11-12' },
      '2026-11-01',
      '2026-11-30'
    )).toBe(true);
    expect(oraInPeriodoReport(
      { stato: 'da_validare', oreNette: 3, data: '2026-11-20' },
      '2026-11-01',
      '2026-11-30',
      { stati: ['da_validare'] }
    )).toBe(true);
  });
});

describe('scadenze-macchine-utils', () => {
  it('Same Dorado 90 con manutenzione + revisione → 2 scadenze', () => {
    const oggi = new Date(2026, 11, 28);
    const macchina = {
      id: 'sd90',
      nome: 'Same Dorado 90',
      tipoMacchina: 'trattore',
      prossimaManutenzione: '2026-12-29',
      prossimaRevisione: '2027-01-10'
    };
    const lista = buildScadenze([macchina], oggi);
    expect(lista).toHaveLength(2);
    expect(lista.map((s) => s.tipoScadenza).sort()).toEqual(['Manutenzione', 'Revisione']);
    expect(scadenzeEntro30Giorni([macchina], oggi)).toHaveLength(2);
    expect(testoConteggioScadenzeEntro30(2)).toBe('2 scadenze entro 30 giorni');
    expect(testoConteggioScadenzeEntro30(1)).toBe('1 scadenza entro 30 giorni');
  });
});

describe('avanzamento-100-e-rinviato', () => {
  it('99,97% arrotondato 100% e ripresa al 100% del residuo → completato_da_approvare', () => {
    expect(percentualeArrotondataComeUi(99.97)).toBe(100);
    expect(lavoroRaggiungeCentoPerCentoUi(99.97, 'in_corso')).toBe(true);
    const ripresa = calcolaProgressoSuperficieLavoro({
      ripresaDaLavoroId: 'padre',
      superficieRipresaHa: 1.2,
      superficieTotaleLavorata: 1.2,
      stato: 'in_corso'
    }, 3.8);
    expect(ripresa.superficieObiettivo).toBe(1.2);
    expect(ripresa.percentuale).toBe(100);
    expect(lavoroRaggiungeCentoPerCentoUi(ripresa.percentuale, 'in_corso')).toBe(true);
  });

  it('Rinviato → nessun ritardo/anticipo (null / —)', () => {
    expect(calcolaStatoProgresso({
      stato: 'sospeso',
      dataInizio: new Date(2026, 9, 1),
      durataPrevista: 5,
      superficieTotaleLavorata: 0.1
    }, { superficie: 2 })).toBe(null);
    const html = readFileSync(path.join(root, 'core/admin/lavori-caposquadra-standalone.html'), 'utf8');
    expect(html).toContain("statiSenzaTabellaMarcia = ['sospeso', 'sospeso_assenza', 'in_standby', 'completato', 'annullato']");
  });
});

describe('miscela-lavori-meccanici', () => {
  it('Semina Meccanica consente il seme facoltativo; Diserbo Meccanico resta senza prodotti', () => {
    expect(tipoLavoroConMiscela('Semina Meccanica')).toBe(false);
    expect(tipoLavoroConSeme('Semina Meccanica')).toBe(true);
    expect(tipoLavoroMostraProdotti('Semina Meccanica')).toBe(true);
    expect(tipoLavoroETrattamento('Semina Meccanica')).toBe(false);
    expect(tipoLavoroConMiscela('Diserbo Meccanico')).toBe(false);
    expect(tipoLavoroConSeme('Diserbo Meccanico')).toBe(false);
    expect(tipoLavoroMostraProdotti('Diserbo Meccanico')).toBe(false);
    expect(tipoLavoroETrattamento('Diserbo Meccanico')).toBe(false);
    expect(tipoLavoroETrattamento('Anticrittogamico Meccanico')).toBe(true);
    expect(tipoLavoroConMiscela('Semina Meccanica', {
      miscelaPrevista: { prodotti: [{ nome: 'Seme mais' }] }
    })).toBe(true);
  });

  it('scarico senza prodotti → nessun-prodotto-previsto in MOTIVI_SENZA_AVVISO', () => {
    expect(MOTIVI_SENZA_AVVISO.has('nessun-prodotto-previsto')).toBe(true);
    expect(MOTIVI_SENZA_AVVISO.has('nessun-prodotto-magazzino')).toBe(false);
  });
});

describe('quaderno-avversita-export', () => {
  it('righeExportRegistroUe esporta avversitaPianificata anche senza numeroRegistrazioneLetto', () => {
    const [riga] = righeExportRegistroUe([{
      haRecord: true,
      data: '2026-11-12',
      prodotti: [{
        prodotto: 'KESTREL',
        avversitaPianificata: 'Oidio',
        quantita: 1
      }]
    }]);
    expect(riga.avversita).toBe('Oidio');
  });
});

describe('integra-note-e-superficie', () => {
  it('Modifica non re-inietta lav.note; superficie 3,801 ha su terreno 3,8 ha al 100% → 15,2 kg', () => {
    const src = readFileSync(path.join(root, 'shared/js/trattamenti-coltura-page.js'), 'utf8');
    expect(src).toContain("campoNoteEd.value = t.note || ''");
    expect(src).not.toMatch(/campoNoteEd\.value = noteModaleDaLavoro/);
    const ha = superficieRealeLavoro(
      { superficieTotaleLavorata: 3.801 },
      { superficie: 3.8 }
    );
    expect(ha).toBe(3.8);
    const da = righeTrattamentoDaMiscela({
      prodotti: [{ nome: 'Zolfo', dosePerEttaro: 4, unita: 'kg' }]
    }, ha);
    expect(da.prodotti[0].quantita).toBe(15.2);
  });
});

describe('avversita-libera-e-citazione', () => {
  it('input libero con scheda: null + nessun bottone .btn mostra frase', () => {
    const htmlLavori = readFileSync(path.join(root, 'core/admin/gestione-lavori-standalone.html'), 'utf8');
    const htmlDiario = readFileSync(path.join(root, 'core/attivita-standalone.html'), 'utf8');
    expect(htmlLavori).toContain('id="lavoro-miscela-avversita"');
    expect(htmlLavori).toContain('list="lavoro-miscela-avversita-list"');
    expect(htmlLavori).not.toMatch(/<select id="lavoro-miscela-avversita"/);
    expect(htmlDiario).toContain('id="attivita-miscela-avversita"');
    expect(htmlDiario).toContain('list="attivita-miscela-avversita-list"');
    const html = htmlRiferimentiEtichettaRiga({ scheda: null, coltura: '', avversita: '' });
    expect(html).not.toContain('mostra frase');
    const htmlForm = readFileSync(path.join(root, 'shared/js/registro-trattamenti-form.js'), 'utf8');
    expect(htmlForm).not.toContain('mostra frase</button>');
    expect(htmlForm).toContain('registro-frase-etichetta');
    const extra = readFileSync(path.join(root, 'shared/js/registro-trattamenti-lavoro.js'), 'utf8');
    expect(extra).toContain('class="miscela-avversita-extra"');
    expect(extra).toContain('type="text" class="miscela-avversita-extra"');
  });
});

describe('tony-summary-scadenze', () => {
  it('Same Dorado 90 con revisione + manutenzione cita entrambe', () => {
    const testo = buildSummaryScadenze([], [{
      nome: 'Same Dorado 90',
      prossimaRevisione: '2027-01-10',
      prossimaManutenzione: '2026-12-29'
    }]);
    expect(testo).toMatch(/Same Dorado 90/);
    expect(testo).toMatch(/revisione/i);
    expect(testo).toMatch(/manutenzione/i);
  });

  it('i 5 campi manutenzione sono nella proiezione getCollectionLight macchine', () => {
    const src = readFileSync(path.join(root, 'functions/index.js'), 'utf8');
    const m = src.match(/getCollectionLight\(tenantId, "macchine", \[([^\]]+)\]/);
    expect(m).toBeTruthy();
    const campi = m[1];
    [
      'prossimaManutenzione',
      'oreProssimaManutenzione',
      'oreAttuali',
      'kmProssimaManutenzione',
      'kmAttuali'
    ].forEach((campo) => {
      expect(campi).toContain('"' + campo + '"');
    });
  });
});

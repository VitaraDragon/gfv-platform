/**
 * Quaderno PR E: voci in app per difesa post-raccolta e concia sementi, volume d'acqua
 * delle irrigazioni fuori dalle orticole, superfici a 4 decimali, concimazioni senza tipo,
 * pulsanti dell'hub bloccati dal primo istante.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TIPI_LAVORO_PREDEFINITI } from '../core/config/app-catalog-seed-data.js';
import { tipoLavoroETrattamento } from '../shared/js/registro-trattamenti-lavoro.js';
import { campiVolumeIrrigazione, MESSAGGIO_VOLUME_NON_VALIDO } from '../shared/js/irrigazione-volume-form.js';
import { volumeM3DaRecord, volumeM3Valido } from '../modules/orticole/models/OrticolaIrrigazione.js';
import { ID_PULSANTI_EXPORT_HUB, righePdfQuaderno } from '../modules/trattamenti/js/registro-export-file.js';
import {
  ETICHETTA_TOTALE_PER_ETTARO,
  TESTO_SISTEMA_TIPO_CONCIME,
  TIPO_CONCIME_DA_INDICARE,
  TRATTINO,
  VOCE_DA_SISTEMARE,
  VOCE_IRRIGAZIONI_SENZA_VOLUME,
  costruisciQuadernoCompleto,
  tipoConcimeDaLavoro
} from '../modules/trattamenti/services/quaderno-completo-export.js';
import { righeExportRegistroUe } from '../modules/trattamenti/services/registro-unico-export.js';

const oggi = new Date(2026, 11, 22);
const periodo = { inizio: '2026-01-01', fine: '2026-12-31', etichetta: 'Anno 2026' };
const meta = { periodo, dataGenerazione: oggi, oggi };

function foglio(q, id) {
  return q.fogli.find((f) => f.id === id);
}

function colonna(f, etichetta) {
  const i = f.intestazioni.indexOf(etichetta);
  if (i < 0) throw new Error('Colonna assente: ' + etichetta);
  return f.righe.map((r) => r[i]);
}

function voceRiepilogo(q, voce) {
  const r = foglio(q, 'informazioni').righe.find((x) => x[0] === voce);
  return r ? r[1] : undefined;
}

function rigaRegistro(tipoLavoro, extra = {}) {
  return {
    id: 'lavoro:' + tipoLavoro,
    fonte: 'lavoro',
    haRecord: true,
    coltura: 'Grano',
    terrenoId: 't1',
    terrenoNome: 'Campo',
    data: '2026-09-10',
    operatore: 'Mario Rossi',
    tipoLavoro,
    prodotti: [{ prodotto: 'Prodotto X', quantita: 1, unita: 'kg', numeroRegistrazione: '12345' }],
    superficieTrattata: 3.841,
    fase3: {},
    ...extra
  };
}

const VIGNA_ALTA = { id: 'va', nome: 'Vigna alta', coltura: 'Sangiovese', superficie: 1.8482780299116552 };

describe('1. difesa post-raccolta e concia sementi in app', () => {
  const tipo = (nome) => TIPI_LAVORO_PREDEFINITI.find((t) => t.nome === nome);

  it('sono tipi predefiniti della categoria trattamenti', () => {
    expect(tipo('Difesa post-raccolta')).toMatchObject({ categoriaCodice: 'trattamenti', descrizione: 'Trattamenti sui prodotti raccolti in magazzino' });
    expect(tipo('Concia sementi')).toMatchObject({ categoriaCodice: 'trattamenti', descrizione: 'Trattamento del seme prima della semina' });
  });

  it('un intervento con quei nomi finisce nel foglio giusto, non in «Difesa colture»', () => {
    const q = costruisciQuadernoCompleto({
      righeRegistro: [rigaRegistro('Difesa post-raccolta'), rigaRegistro('Concia sementi'), rigaRegistro('Trattamento Meccanico')]
    }, meta);
    expect(foglio(q, 'trattamentiProdotti').righe).toHaveLength(1);
    expect(foglio(q, 'trattamentiSementi').righe).toHaveLength(1);
    expect(foglio(q, 'trattamentiColture').righe).toHaveLength(1);
    expect(voceRiepilogo(q, 'Interventi di difesa post-raccolta')).toBe(1);
    expect(voceRiepilogo(q, 'Sementi conciate (interventi)')).toBe(1);
  });

  it('nel form lavoro contano come trattamento (prodotti, dose, n. registrazione)', () => {
    expect(tipoLavoroETrattamento('Difesa post-raccolta')).toBe(true);
    expect(tipoLavoroETrattamento('Concia sementi')).toBe(true);
    expect(tipoLavoroETrattamento('Concimazione organica')).toBe(false);
    expect(tipoLavoroETrattamento('Concimazione minerale')).toBe(false);
    expect(tipoLavoroETrattamento('Raccolta Manuale')).toBe(false);
    expect(tipoLavoroETrattamento('Semina Meccanica')).toBe(false);
  });

  it('«Concimazione organica» e «Concimazione minerale» sono predefiniti e danno il tipo di concime', () => {
    expect(tipo('Concimazione organica')).toMatchObject({ categoriaCodice: 'concimazione' });
    expect(tipo('Concimazione minerale')).toMatchObject({ categoriaCodice: 'concimazione' });
    expect(tipoConcimeDaLavoro('Concimazione organica')).toBe('organico');
    expect(tipoConcimeDaLavoro('Concimazione minerale')).toBe('minerale');
  });

  it('nomi dei tipi predefiniti unici (il seed li riconosce per nome)', () => {
    const nomi = TIPI_LAVORO_PREDEFINITI.map((t) => t.nome.toLowerCase());
    expect(new Set(nomi).size).toBe(nomi.length);
  });
});

describe('2. irrigazione con volume in m³ fuori dalle orticole', () => {
  const categoriaPerNomeTipo = { 'irrigazione a goccia': 'trattamenti' };

  it('lavoro di irrigazione su vigneto con 120 m³ → 120', () => {
    const q = costruisciQuadernoCompleto({
      terreni: [VIGNA_ALTA],
      categoriaPerNomeTipo,
      lavori: [{ id: 'l1', tipoLavoro: 'Irrigazione a goccia', terrenoId: 'va', dataInizio: '2026-07-10', stato: 'completato', volumeM3: 120, unitaVolume: 'm3' }]
    }, meta);
    expect(colonna(foglio(q, 'irrigazioni'), 'Volume (m³)')).toEqual([120]);
    expect(voceRiepilogo(q, VOCE_IRRIGAZIONI_SENZA_VOLUME)).toBe(0);
  });

  it('attività del Diario con volume; vecchio record senza unità resta leggibile; senza volume → «—»', () => {
    const q = costruisciQuadernoCompleto({
      terreni: [VIGNA_ALTA],
      categoriaPerNomeTipo,
      attivita: [
        { id: 'a1', tipoLavoro: 'Irrigazione a goccia', terrenoId: 'va', data: '2026-07-01', volumeM3: '35,5' },
        { id: 'a2', tipoLavoro: 'Irrigazione a goccia', terrenoId: 'va', data: '2026-07-02', volume: '80' },
        { id: 'a3', tipoLavoro: 'Irrigazione a goccia', terrenoId: 'va', data: '2026-07-03' },
        { id: 'a4', tipoLavoro: 'Irrigazione a goccia', terrenoId: 'va', data: '2026-07-04', volume: 'tanta' }
      ]
    }, meta);
    expect(colonna(foglio(q, 'irrigazioni'), 'Volume (m³)')).toEqual([35.5, 80, TRATTINO, TRATTINO]);
    expect(voceRiepilogo(q, VOCE_IRRIGAZIONI_SENZA_VOLUME)).toBe(2);
  });

  it('il record orticole collegato vince sul volume del lavoro', () => {
    const q = costruisciQuadernoCompleto({
      categoriaPerNomeTipo,
      lavori: [{ id: 'l1', tipoLavoro: 'Irrigazione a goccia', terrenoId: 't1', dataInizio: '2026-07-10', stato: 'completato', volumeM3: 120 }],
      irrigazioni: [{ id: 'i1', lavoroId: 'l1', data: '2026-07-10', volumeM3: 95 }]
    }, meta);
    expect(colonna(foglio(q, 'irrigazioni'), 'Volume (m³)')).toEqual([95]);
  });

  it('volumi: numero > 0 o niente, mai errore sui vecchi dati', () => {
    expect(volumeM3Valido(120)).toBe(120);
    expect(volumeM3Valido('12,5')).toBe(12.5);
    expect(volumeM3Valido(0)).toBeNull();
    expect(volumeM3Valido('-3')).toBeNull();
    expect(volumeM3Valido('120 litri')).toBeNull();
    expect(volumeM3DaRecord({ volume: 40 })).toBe(40);
    expect(volumeM3DaRecord({ volumeM3: 10, volume: 40 })).toBe(10);
    expect(volumeM3DaRecord(null)).toBeNull();
  });

  it('salvataggio: solo per tipi di irrigazione, `volumeM3` con unità m3', () => {
    expect(campiVolumeIrrigazione({ tipoLavoro: 'Potatura', valore: '120' })).toEqual({ campi: {}, errore: null });
    expect(campiVolumeIrrigazione({ tipoLavoro: 'Irrigazione a goccia', valore: '120' }))
      .toEqual({ campi: { volumeM3: 120, unitaVolume: 'm3' }, errore: null });
    expect(campiVolumeIrrigazione({ tipoLavoro: 'Irrigazione a goccia', valore: '' })).toEqual({ campi: {}, errore: null });
    expect(campiVolumeIrrigazione({ tipoLavoro: 'Irrigazione a goccia', valore: '0' }).errore).toBe(MESSAGGIO_VOLUME_NON_VALIDO);
    const elimina = () => 'ELIMINA';
    expect(campiVolumeIrrigazione({ tipoLavoro: 'Irrigazione a goccia', valore: '', originale: { volumeM3: 50 }, eliminaCampo: elimina }).campi)
      .toEqual({ volumeM3: 'ELIMINA', unitaVolume: 'ELIMINA' });
  });

  it('il form lavoro e il Diario hanno il campo «Acqua distribuita (m³)», nascosto di partenza', () => {
    const lavori = readFileSync(join(process.cwd(), 'core/admin/gestione-lavori-standalone.html'), 'utf8');
    const diario = readFileSync(join(process.cwd(), 'core/attivita-standalone.html'), 'utf8');
    expect(lavori).toContain('id="lavoro-volume-irrigazione-group" style="display: none;"');
    expect(lavori).toContain('Acqua distribuita (m³)');
    expect(diario).toContain('id="attivita-volume-irrigazione-group" style="display: none;"');
    expect(diario).toContain('Acqua distribuita (m³)');
  });
});

describe('3. superfici in ettari e concimazione senza tipo', () => {
  const prodotti = [
    { id: 'urea', nome: 'Urea', categoria: 'fertilizzanti', tipoConcime: 'minerale', titoloN: 46, unitaMisura: 'kg' },
    { id: 'misto', nome: 'Concime senza tipo', categoria: 'fertilizzanti', titoloN: 10, unitaMisura: 'kg' }
  ];

  function quaderno() {
    return costruisciQuadernoCompleto({
      terreni: [VIGNA_ALTA],
      prodotti,
      concimazioni: [
        { id: 'c1', data: '2026-03-01', terrenoId: 'va', tipoLavoro: 'Concimazione', prodotti: [{ prodottoId: 'urea', quantita: 100 }] },
        { id: 'c2', data: '2026-04-01', terrenoId: 'va', tipoLavoro: 'Concimazione', prodotti: [{ prodottoId: 'misto', quantita: 100 }] }
      ]
    }, meta);
  }

  it('«Vigna alta» esce con 1.8483 ha, numero, e nessuna superficie ha più di 4 decimali', () => {
    const q = quaderno();
    const superfici = colonna(foglio(q, 'fertilizzazioneMinerale'), 'Superficie (ha)').filter((v) => typeof v === 'number');
    expect(superfici).toEqual([1.8483, 1.8483]);
    superfici.forEach((n) => expect(String(n).split('.')[1].length).toBeLessThanOrEqual(4));
  });

  it('PDF: superficie con la virgola su una riga; Excel resta numero', () => {
    const f = foglio(quaderno(), 'fertilizzazioneMinerale');
    const i = f.intestazioni.indexOf('Superficie (ha)');
    const pdf = righePdfQuaderno(f.colonne, f.righe);
    expect(pdf[0][i]).toBe('1,8483');
    expect(f.righe[0][i]).toBe(1.8483);
  });

  it('«Difesa colture»: 3,841 ha nel PDF del quaderno, l\'export UE/AGEA resta numero 3.841', () => {
    const q = costruisciQuadernoCompleto({ righeRegistro: [rigaRegistro('Trattamento Meccanico')] }, meta);
    const f = foglio(q, 'trattamentiColture');
    const i = f.intestazioni.indexOf('Superficie (ha)');
    expect(f.righe[0][i]).toBe(3.841);
    expect(righePdfQuaderno(f.colonne, f.righe)[0][i]).toBe('3,841');
    expect(righeExportRegistroUe([rigaRegistro('Trattamento Meccanico')])[0].superficieHa).toBe(3.841);
  });

  it('le voci senza tipo restano in fondo al minerale ma non entrano nei totali per ettaro', () => {
    const q = quaderno();
    const f = foglio(q, 'fertilizzazioneMinerale');
    expect(colonna(f, 'Tipo')).toContain(TIPO_CONCIME_DA_INDICARE);
    const kgN = 100 * 0.46 / 1.8483;
    expect(f.totali).toHaveLength(1);
    expect(f.totali[0].kgNHa).toBeCloseTo(kgN, 1);
    const totale = f.righe.find((r) => r.includes(ETICHETTA_TOTALE_PER_ETTARO));
    expect(totale[f.intestazioni.indexOf('kg N/ha')]).toBeCloseTo(kgN, 1);
  });

  it('il Riepilogo dice come sistemare le voci senza tipo, solo se ce ne sono', () => {
    expect(voceRiepilogo(quaderno(), 'Fertilizzanti senza tipo (organico o minerale da indicare)')).toBe(1);
    expect(voceRiepilogo(quaderno(), VOCE_DA_SISTEMARE)).toBe(TESTO_SISTEMA_TIPO_CONCIME);
    const pulito = costruisciQuadernoCompleto({
      terreni: [VIGNA_ALTA],
      prodotti,
      concimazioni: [{ id: 'c1', data: '2026-03-01', terrenoId: 'va', prodotti: [{ prodottoId: 'urea', quantita: 100 }] }]
    }, meta);
    expect(voceRiepilogo(pulito, VOCE_DA_SISTEMARE)).toBeUndefined();
  });
});

describe('4. pulsanti dell\'hub bloccati dal primo istante', () => {
  it('i 4 pulsanti partono nascosti e disattivati', () => {
    const html = readFileSync(join(process.cwd(), 'modules/trattamenti/views/trattamenti-hub-standalone.html'), 'utf8');
    ID_PULSANTI_EXPORT_HUB.forEach((id) => {
      expect(html).toMatch(new RegExp('id="' + id + '" hidden disabled>'));
    });
  });

  it('l\'attesa parte prima che i pulsanti diventino visibili', () => {
    const js = readFileSync(join(process.cwd(), 'modules/trattamenti/js/hub-trattamenti-page.js'), 'utf8');
    const attesa = js.indexOf('impostaAttesaPulsantiExport(document, true)');
    expect(attesa).toBeGreaterThan(-1);
    expect(attesa).toBeLessThan(js.indexOf('await collegaExportRegistro(document'));
    expect(attesa).toBeLessThan(js.indexOf('await collegaExportQuadernoCompleto(document'));
  });
});

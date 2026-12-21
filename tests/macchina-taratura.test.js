/**
 * Quaderno di campagna — taratura dell'irroratrice.
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../core/services/firebase-service.js', () => ({
  timestampToDate: (value) => (value && value.toDate ? value.toDate() : value),
  dateToTimestamp: (value) => value
}));
import { Macchina } from '../modules/parco-macchine/models/Macchina.js';
import {
  CHIAVI_TARATURA,
  campiTaraturaPerSalvataggio,
  suggerisciScadenzaTaratura,
  taraturaScaduta
} from '../modules/parco-macchine/lib/macchina-taratura.js';

const BASE = {
  nome: 'Atomizzatore',
  tipoMacchina: 'attrezzo',
  categoriaId: 'botte',
  cavalliMinimiRichiesti: 50
};

describe('Macchina — campi taratura', () => {
  it('i tre campi nuovi passano dal costruttore a toFirestore', () => {
    const m = new Macchina({
      ...BASE,
      dataControlloFunzionale: new Date('2026-05-01T00:00:00Z'),
      numeroAttestatoTaratura: ' ATT-77 ',
      scadenzaTaratura: new Date('2029-05-01T00:00:00Z'),
      centroProvaTaratura: 'Centro prova Verona'
    });
    expect(m.numeroAttestatoTaratura).toBe('ATT-77');
    expect(m.scadenzaTaratura).toBeInstanceOf(Date);
    const out = m.toFirestore();
    expect(out.numeroAttestatoTaratura).toBe('ATT-77');
    expect(out.scadenzaTaratura).toBeInstanceOf(Date);
    expect(out.centroProvaTaratura).toBe('Centro prova Verona');
    const riletta = new Macchina(out);
    expect(riletta.scadenzaTaratura).toBeInstanceOf(Date);
    expect(riletta.centroProvaTaratura).toBe('Centro prova Verona');
  });

  it('la scadenza da Timestamp diventa una data', () => {
    const ts = { toDate: () => new Date('2029-01-15T00:00:00Z') };
    expect(new Macchina({ ...BASE, scadenzaTaratura: ts }).scadenzaTaratura).toBeInstanceOf(Date);
  });

  it('un documento vecchio senza campi non riceve chiavi nuove', () => {
    const vecchia = new Macchina({ ...BASE });
    vecchia.update({ note: 'revisione' });
    const out = vecchia.toFirestore();
    for (const chiave of [...CHIAVI_TARATURA, 'dataControlloFunzionale']) {
      expect(out).not.toHaveProperty(chiave);
    }
  });

  it('i campi presenti restano dopo update', () => {
    const m = new Macchina({ ...BASE, numeroAttestatoTaratura: 'A1', scadenzaTaratura: null });
    m.update({ centroProvaTaratura: 'CP' });
    expect(m.toFirestore()).toMatchObject({ numeroAttestatoTaratura: 'A1', scadenzaTaratura: null });
  });
});

describe('macchina-taratura', () => {
  it('suggerisce controllo + 3 anni, senza saltare sabato e domenica', () => {
    expect(suggerisciScadenzaTaratura('2026-05-02')).toBe('2029-05-02');
    expect(suggerisciScadenzaTaratura('2024-02-29')).toBe('2027-02-28');
    expect(suggerisciScadenzaTaratura('')).toBe('');
    expect(suggerisciScadenzaTaratura('non è una data')).toBe('');
  });

  it('taratura scaduta solo se la scadenza è prima di oggi', () => {
    const oggi = new Date(2026, 11, 21);
    expect(taraturaScaduta({ scadenzaTaratura: new Date(2026, 11, 20) }, oggi)).toBe(true);
    expect(taraturaScaduta({ scadenzaTaratura: new Date(2026, 11, 21) }, oggi)).toBe(false);
    expect(taraturaScaduta({ scadenzaTaratura: { seconds: Date.UTC(2020, 0, 1) / 1000 } }, oggi)).toBe(true);
    expect(taraturaScaduta({}, oggi)).toBe(false);
    expect(taraturaScaduta(null, oggi)).toBe(false);
  });

  it('salvataggio: campi vuoti non diventano chiavi su una macchina vecchia', () => {
    expect(campiTaraturaPerSalvataggio({ numeroAttestatoTaratura: '', scadenzaTaratura: '', centroProvaTaratura: ' ' }, { nome: 'x' })).toEqual({});
    expect(campiTaraturaPerSalvataggio({}, null)).toEqual({});
  });

  it('salvataggio: valori compilati e svuotamento di un campo già presente', () => {
    const out = campiTaraturaPerSalvataggio(
      { numeroAttestatoTaratura: ' A-1 ', scadenzaTaratura: '2029-05-02', centroProvaTaratura: '' },
      { centroProvaTaratura: 'Vecchio centro' },
      (iso) => `TS(${iso})`
    );
    expect(out).toEqual({
      numeroAttestatoTaratura: 'A-1',
      scadenzaTaratura: 'TS(2029-05-02)',
      centroProvaTaratura: null
    });
  });

  it('il form ha il titolo e le etichette nuove dentro il gruppo esistente', () => {
    const html = readFileSync(join(process.cwd(), 'core/admin/gestione-macchine-standalone.html'), 'utf8');
    const inizio = html.indexOf('id="macchina-controllo-funzionale-group"');
    const gruppo = html.slice(inizio, html.indexOf('id="gruppo-contatore-ore"'));
    expect(gruppo).toContain('hidden');
    expect(gruppo).toContain("Taratura dell'irroratrice");
    expect(gruppo).toContain('Numero attestato / ID taratura');
    expect(gruppo).toContain('Data ultimo controllo funzionale');
    expect(gruppo).toContain('Scadenza taratura');
    expect(gruppo).toContain('Centro prova che ha fatto il controllo');
  });
});

import { describe, expect, it } from 'vitest';
import { aggiornaOpzioniDaGuasti, macchinaSelezionabile, suffissoMacchinaNonSelezionabile } from '../core/js/macchina-selezionabile.js';

describe('macchinaSelezionabile', () => {
  const guasta = { id: 'm1', nome: 'Lamborghini', stato: 'guasto', tipoMacchina: 'trattore' };
  const inCorso = { id: 'm2', nome: 'Fiat', stato: 'guasto-lavoro-in-corso', tipoMacchina: 'trattore' };
  const officina = { id: 'm3', nome: 'Same', stato: 'in_manutenzione', tipoMacchina: 'trattore' };
  const dismessa = { id: 'm4', nome: 'Vecchia', stato: 'dismesso', tipoMacchina: 'trattore' };
  const libera = { id: 'm5', nome: 'Fendt', stato: 'disponibile', tipoMacchina: 'trattore' };

  it('esclude guasto, guasto in corso, manutenzione e dismesso nei form nuovi', () => {
    for (const ctx of ['nuovo-lavoro', 'nuove-ore', 'nuovo-guasto']) {
      expect(macchinaSelezionabile(guasta, { contesto: ctx }).ok).toBe(false);
      expect(macchinaSelezionabile(inCorso, { contesto: ctx }).ok).toBe(false);
      expect(macchinaSelezionabile(officina, { contesto: ctx }).ok).toBe(false);
      expect(macchinaSelezionabile(dismessa, { contesto: ctx }).ok).toBe(false);
      expect(macchinaSelezionabile(libera, { contesto: ctx }).ok).toBe(true);
    }
  });

  it('in sola visualizzazione le mostra tutte', () => {
    expect(macchinaSelezionabile(guasta, { contesto: 'visualizzazione' }).ok).toBe(true);
    expect(macchinaSelezionabile(dismessa, 'visualizzazione').ok).toBe(true);
  });

  it('il mezzo già assegnato al lavoro che si modifica resta selezionabile', () => {
    expect(macchinaSelezionabile(guasta, {
      contesto: 'nuovo-lavoro',
      giaAssegnataAlLavoro: true
    }).ok).toBe(true);
    expect(macchinaSelezionabile(guasta, {
      contesto: 'nuovo-guasto',
      giaAssegnataAlLavoro: true
    }).ok).toBe(false);
  });

  it('un guasto aperto sulla stessa macchina la segna già in guasto', () => {
    const esito = macchinaSelezionabile(libera, { contesto: 'nuovo-guasto', guastoAperto: true });
    expect(esito.ok).toBe(false);
    expect(suffissoMacchinaNonSelezionabile(esito)).toBe(' (già in guasto)');
  });

  it('haGuastoAperto blocca trattore e attrezzo anche se lo stato non è ancora guasto', () => {
    const trattore = { id: 't1', nome: 'T4', stato: 'disponibile', tipoMacchina: 'trattore', haGuastoAperto: true };
    const attrezzo = { id: 'a1', nome: 'Botte', stato: 'in_uso', tipoMacchina: 'attrezzo', haGuastoAperto: true };
    expect(macchinaSelezionabile(trattore, { contesto: 'nuovo-lavoro' }).ok).toBe(false);
    expect(macchinaSelezionabile(attrezzo, { contesto: 'nuove-ore' }).ok).toBe(false);
    expect(suffissoMacchinaNonSelezionabile(macchinaSelezionabile(trattore, { contesto: 'nuovo-lavoro' }))).toBe(' (già in guasto)');
  });

  it('in modifica il mezzo già assegnato resta selezionabile anche con haGuastoAperto', () => {
    const trattore = { id: 't1', nome: 'T4', stato: 'disponibile', tipoMacchina: 'trattore', haGuastoAperto: true };
    expect(macchinaSelezionabile(trattore, {
      contesto: 'nuovo-lavoro',
      giaAssegnataAlLavoro: true
    }).ok).toBe(true);
  });
});

describe('aggiornaOpzioniDaGuasti', () => {
  const opzioneFerma = {
    value: 'm5',
    disabled: true,
    textContent: '🚜 Fendt (già in guasto)',
    dataset: { giaGuasto: '1', etichettaBase: '🚜 Fendt', suffisso: ' (già in guasto)' }
  };

  it('riabilita il mezzo se il guasto non è più aperto e lo stato lo permette', () => {
    const out = aggiornaOpzioniDaGuasti([opzioneFerma], [], {
      m5: { id: 'm5', nome: 'Fendt', stato: 'disponibile' }
    });
    expect(out[0].cambiata).toBe(true);
    expect(out[0].disabled).toBe(false);
    expect(out[0].giaGuasto).toBe('');
    expect(out[0].suffisso).toBe('');
    expect(out[0].textContent).toBe('🚜 Fendt');
  });

  it('non tocca il mezzo se un guasto del tenant è ancora aperto', () => {
    const out = aggiornaOpzioniDaGuasti(
      [opzioneFerma],
      [{ stato: 'in-attesa', componenteGuasto: 'trattore', macchinaId: 'm5' }],
      { m5: { id: 'm5', stato: 'disponibile' } }
    );
    expect(out[0].cambiata).toBe(false);
    expect(out[0].disabled).toBe(true);
    expect(out[0].suffisso).toBe(' (già in guasto)');
  });

  it('se lo stato è ancora guasto resta disabilitato', () => {
    const out = aggiornaOpzioniDaGuasti([opzioneFerma], [{ stato: 'annullato', componenteGuasto: 'trattore', macchinaId: 'm5' }], {
      m5: { id: 'm5', stato: 'guasto' }
    });
    expect(out[0].disabled).toBe(true);
    expect(out[0].suffisso).toBe(' (già in guasto)');
    expect(out[0].giaGuasto).toBe('1');
  });

  it('marca già in guasto un mezzo ancora selezionabile se un altro utente ha un guasto aperto', () => {
    const opzioneLibera = {
      value: 't1',
      disabled: false,
      textContent: '🚜 Same Dorado 90',
      dataset: { etichettaBase: '🚜 Same Dorado 90', suffisso: '', giaGuasto: '' }
    };
    const out = aggiornaOpzioniDaGuasti(
      [opzioneLibera],
      [{ stato: 'in-attesa', componenteGuasto: 'entrambi', macchinaId: 't1', attrezzoId: 'a1', segnalatoDa: 'altro' }],
      { t1: { id: 't1', nome: 'Same Dorado 90', stato: 'disponibile', tipoMacchina: 'trattore' } }
    );
    expect(out[0].cambiata).toBe(true);
    expect(out[0].disabled).toBe(true);
    expect(out[0].suffisso).toBe(' (già in guasto)');
  });
});

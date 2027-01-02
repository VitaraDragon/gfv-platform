/**
 * Fix sistemico post giro completo: ripresa, ore da validare, scarico, registro.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  costruisciNoteRipresa,
  calcolaProgressoSuperficieLavoro,
  mappaPadriConRipresa
} from '../core/services/lavoro-ripresa-criteri.js';
import {
  ripartisciOreDaValidare,
  testoOreInAttesaCapisquadraManager,
  testoOreDaValidareAziendali
} from '../core/services/manodopera-ore-validazione-scope.js';
import { htmlRiepilogoMiscela } from '../shared/js/riepilogo-miscela.js';
import { concentrazioneMiscela } from '../shared/js/carico-botte.js';
import { calcolaStatoProgresso } from '../core/admin/js/gestione-lavori-utils.js';
import {
  COLONNE_EXPORT_REGISTRO_UE,
  righeExportRegistroUe
} from '../modules/trattamenti/services/registro-unico-export.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const FIRESTORE_ID = 'abc123XYZ_lavoroPadre99';

describe('costruisciNoteRipresa', () => {
  it('non inserisce ID Firestore e distingue rinviato, sospeso e assenza', () => {
    const rinviato = costruisciNoteRipresa({
      id: FIRESTORE_ID,
      stato: 'sospeso',
      sospensioneCausa: 'Maltempo',
      note: 'Filari bagnati'
    });
    expect(rinviato).toMatch(/Ripresa di lavoro rinviato per maltempo/);
    expect(rinviato).not.toMatch(/sospeso/);
    expect(rinviato).not.toContain(FIRESTORE_ID);
    expect(rinviato).toContain('Filari bagnati');

    const assenza = costruisciNoteRipresa({
      id: FIRESTORE_ID,
      stato: 'in_standby',
      note: ''
    });
    expect(assenza).toMatch(/Ripresa di lavoro sospeso per assenza/);
    expect(assenza).not.toContain(FIRESTORE_ID);

    const sospeso = costruisciNoteRipresa({
      id: FIRESTORE_ID,
      stato: 'sospeso',
      sospensioneCausa: 'Guasto',
      note: 'Trattore fermo'
    });
    expect(sospeso).toMatch(/Ripresa di lavoro sospeso/);
    expect(sospeso).not.toMatch(/rinviato/);
    expect(sospeso).not.toMatch(/per assenza/);
    expect(sospeso).toContain('Trattore fermo');
    expect(sospeso).not.toContain(FIRESTORE_ID);
  });

  it('non duplica le note del lavoro precedente', () => {
    const note = costruisciNoteRipresa({
      stato: 'sospeso',
      sospensioneCausa: 'Guasto',
      note: 'Guasto. Ripresa di lavoro sospeso. Guasto.'
    });
    const occorrenze = note.toLowerCase().split('guasto').length - 1;
    expect(occorrenze).toBeLessThanOrEqual(2);
    expect(note.match(/Ripresa di lavoro sospeso/g)).toHaveLength(1);
  });
});

describe('calcolaProgressoSuperficieLavoro', () => {
  it('ripresa appena creata: 0% sulla quota residua', () => {
    const ripresa = {
      ripresaDaLavoroId: 'padre',
      superficieRipresaHa: 0.95,
      superficieTotaleLavorata: 0,
      stato: 'assegnato'
    };
    const p = calcolaProgressoSuperficieLavoro(ripresa, 3.1);
    expect(p.superficieObiettivo).toBe(0.95);
    expect(p.superficieLavorata).toBe(0);
    expect(p.percentuale).toBe(0);
  });

  it('ripresa parziale usa gli ettari già fatti, completata piena arriva al 100%', () => {
    const parziale = calcolaProgressoSuperficieLavoro({
      ripresaDaLavoroId: 'padre',
      superficieRipresaHa: 0.95,
      superficieTotaleLavorata: 0.4,
      stato: 'in_corso',
      completamentoParziale: true
    }, 3.1);
    expect(parziale.superficieLavorata).toBe(0.4);
    expect(parziale.percentuale).toBe(42);

    const fatta = calcolaProgressoSuperficieLavoro({
      ripresaDaLavoroId: 'padre',
      superficieRipresaHa: 0.95,
      superficieTotaleLavorata: 0.95,
      stato: 'completato',
      completamentoParziale: false
    }, 3.1);
    expect(fatta.percentuale).toBe(100);
    expect(fatta.superficieLavorata).toBe(0.95);
  });
});

describe('mappaPadriConRipresa', () => {
  it('nasconde Crea ripresa con figlio attivo o completato, la mostra se il figlio è annullato', () => {
    const lista = [
      { id: 'padre', stato: 'sospeso' },
      { id: 'figlio-ok', stato: 'assegnato', ripresaDaLavoroId: 'padre' }
    ];
    expect(mappaPadriConRipresa(lista).has('padre')).toBe(true);

    const completata = [
      { id: 'padre', stato: 'sospeso' },
      { id: 'figlio-ok', stato: 'completato', ripresaDaLavoroId: 'padre' }
    ];
    expect(mappaPadriConRipresa(completata).has('padre')).toBe(true);

    const annullata = [
      { id: 'padre', stato: 'sospeso' },
      { id: 'figlio-no', stato: 'annullato', ripresaDaLavoroId: 'padre' }
    ];
    expect(mappaPadriConRipresa(annullata).has('padre')).toBe(false);
  });
});

describe('ripartisciOreDaValidare', () => {
  const lavoroSquadra = { id: 'ls', caposquadraId: 'capo1', terrenoId: 't1' };
  const lavoroAutonomo = { id: 'la', operaioId: 'opA', terrenoId: 't1' };
  const terreno = { id: 't1', stato: 'attivo' };

  it('separa coda manager, attesa capisquadra e totale aziendale', () => {
    const righe = [
      { id: '1', stato: 'da_validare', oreNette: 4, operaioId: 'opA', lavoro: lavoroAutonomo, terreno },
      { id: '2', stato: 'da_validare', oreNette: 2.5, operaioId: 'capo1', lavoro: lavoroSquadra, terreno },
      { id: '3', stato: 'da_validare', oreNette: 8, operaioId: 'op2', lavoro: lavoroSquadra, terreno }
    ];
    const riparto = ripartisciOreDaValidare(righe, {
      userId: 'mgr1',
      isManager: true,
      isCaposquadra: false
    });
    expect(riparto.oreCodaCorrente).toBe(6.5);
    expect(riparto.oreInAttesaCapisquadra).toBe(8);
    expect(riparto.oreTotaliAziendali).toBe(14.5);
    expect(testoOreInAttesaCapisquadraManager(riparto)).toBe(
      '+ 8h 00min di operai in squadra in attesa di validazione dai capisquadra (totale aziendale: 14h 30min)'
    );
    expect(testoOreDaValidareAziendali({
      oreTotaliAziendali: 14.5,
      oreInAttesaCapisquadra: 8,
      oreCodaManager: 6.5
    })).toMatch(/Totale aziendale \(Titolare \+ Capisquadra\)/);
  });

  it('esclude lavori in sola lettura', () => {
    const riparto = ripartisciOreDaValidare([
      {
        id: 'arch',
        stato: 'da_validare',
        oreNette: 5,
        operaioId: 'op2',
        lavoro: lavoroSquadra,
        terreno: { id: 't1', stato: 'archiviato' }
      }
    ], { userId: 'mgr1', isManager: true });
    expect(riparto.oreTotaliAziendali).toBe(0);
  });
});

describe('report manodopera allineato alle statistiche', () => {
  it('buildLinesDaValidare esclude isLavoroSolaLettura', () => {
    const src = readFileSync(join(__dirname, '../modules/report/services/report-manodopera-service.js'), 'utf8');
    expect(src).toContain('isLavoroSolaLettura');
    expect(src).toMatch(/if \(isLavoroSolaLettura\(lavData, terreno \|\| null\)\) continue;/);
  });
});

describe('riepilogo miscela e carico botte', () => {
  it('separa Dose scelta e Concentrazione e arrotonda a 1 decimale', () => {
    const html = htmlRiepilogoMiscela({
      ettolitriPerEttaro: 3,
      ettolitriTotali: 3,
      superficieHa: 1,
      capacitaBotteHl: 4,
      prodotti: [{ nome: 'Rame', dosePerEttaro: 1, unita: 'kg', quantita: 1 }]
    });
    expect(html).toContain('Dose per ettaro:');
    expect(html).toContain(' · Concentrazione:');
    expect(html).toContain('333,3 g/hl');
    expect(concentrazioneMiscela({ doseHa: 0.48, unita: 'L', acquaHlHa: 10 }).testo).toBe('48 ml/hl');
  });
});

describe('calcolaStatoProgresso su stati chiusi o fermi', () => {
  it('restituisce null su sospeso, assenza, annullato e completato', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 21, 13, 0));
    const base = { dataInizio: new Date(2026, 9, 21), durataPrevista: 1 };
    expect(calcolaStatoProgresso({ ...base, stato: 'sospeso' }, { superficie: 1 })).toBe(null);
    expect(calcolaStatoProgresso({ ...base, stato: 'sospeso_assenza' }, { superficie: 1 })).toBe(null);
    expect(calcolaStatoProgresso({ ...base, stato: 'annullato' }, { superficie: 1 })).toBe(null);
    expect(calcolaStatoProgresso({ ...base, stato: 'completato' }, { superficie: 1 })).toBe(null);
    vi.useRealTimers();
  });
});

describe('export registro UE', () => {
  it('usa fallback appezzamento e avversità e include la colonna Note', () => {
    expect(COLONNE_EXPORT_REGISTRO_UE.map((c) => c.id).at(-1)).toBe('note');
    const [riga] = righeExportRegistroUe([{
      haRecord: true,
      terrenoNome: 'Vigna Alta',
      avversita: 'Peronospora',
      note: 'Trattato al mattino',
      prodotti: [{ prodotto: 'Rame', dosaggio: 2, quantita: 4, unita: 'kg' }],
      fase3: {}
    }]);
    expect(riga.appezzamento).toBe('Vigna Alta');
    expect(riga.avversita).toBe('Peronospora');
    expect(riga.note).toBe('Trattato al mattino');
  });
});

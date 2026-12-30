/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi } from 'vitest';
import {
  isMezzoInUso,
  etichettaOpzioneMezzo,
  trovaUtilizzoMezzo,
  messaggioAvvisoMezzoInUso,
  messaggioConfermaMezzoInUso,
  messaggioAvvisoMezzoPrevisto,
  trovaLavoroPrevistoMezzo,
  mezzoGiaDellEntitaInModifica,
  aggiornaAvvisoSottoTendina,
  confermaSalvataggioMezzoInUso,
  ensureAvvisoElement
} from '../core/js/mezzo-in-uso-avviso.js';

describe('mezzo-in-uso-avviso (B6)', () => {
  it('etichetta: trattore in uso resta con testo leggibile «— in uso»', () => {
    const lavoriInCorso = [{ id: 'l1', stato: 'in_corso', macchinaId: 't-fiat' }];
    expect(etichettaOpzioneMezzo('Fiat 100 (100 CV)', { id: 't-fiat', stato: 'in_uso' }, lavoriInCorso))
      .toBe('Fiat 100 (100 CV) — in uso');
    expect(etichettaOpzioneMezzo('Fiat 100', { stato: 'disponibile' }))
      .toBe('Fiat 100');
    expect(isMezzoInUso({ id: 't-fiat', stato: 'in-uso' }, lavoriInCorso)).toBe(true);
  });

  it('mezzo salvato in_uso senza lavoro in corso appare libero', () => {
    expect(isMezzoInUso({ id: 't1', stato: 'in_uso' }, [])).toBe(false);
    expect(etichettaOpzioneMezzo('Fiat 100', { id: 't1', stato: 'in_uso' }, [])).toBe('Fiat 100');
  });

  it('trovaUtilizzoMezzo: attività senza fine; esclude attività in modifica', () => {
    const attivita = [
      { id: 'a1', macchinaId: 't1', tipoLavoro: 'Erpicatura', terrenoNome: 'Campo Nord', data: '2026-11-03', orarioInizio: '08:00' },
      { id: 'a2', macchinaId: 't1', tipoLavoro: 'Altro', orarioFine: '12:00', orarioInizio: '09:00' }
    ];
    const u = trovaUtilizzoMezzo('t1', { attivita, escludiAttivitaId: null });
    expect(u.titolo).toContain('Erpicatura');
    expect(u.titolo).toContain('Campo Nord');
    expect(trovaUtilizzoMezzo('t1', { attivita, escludiAttivitaId: 'a1' })).toBeNull();
  });

  it('messaggio avviso con nome attività; fallback generico', () => {
    const msg = messaggioAvvisoMezzoInUso({
      tipo: 'attivita',
      titolo: 'Erpicatura – Campo Nord',
      data: '2026-11-03',
      orario: '08:00'
    });
    expect(msg).toContain('Erpicatura – Campo Nord');
    expect(msg).toContain('03/11/2026');
    expect(msg).toContain('8:00'.replace('8:00', '08:00'));
    expect(messaggioAvvisoMezzoInUso(null)).toBe('Questo trattore risulta già in uso.');
  });

  it('nessun avviso se mezzo già dell\'entità in modifica', () => {
    expect(mezzoGiaDellEntitaInModifica('t1', { macchinaIdCorrente: 't1' })).toBe(true);
    expect(mezzoGiaDellEntitaInModifica('t1', { macchinaIdCorrente: 't2' })).toBe(false);
  });

  it('jsdom: select in_uso non disabled; selezione mostra avviso; libero no', () => {
    document.body.innerHTML = '<div class="form-group"><select id="attivita-macchina"><option value="">--</option></select></div>';
    const select = document.getElementById('attivita-macchina');
    const opt = document.createElement('option');
    opt.value = 't1';
    opt.textContent = etichettaOpzioneMezzo('Trattore X', { stato: 'in_uso' });
    opt.disabled = false;
    select.appendChild(opt);
    expect(opt.disabled).toBe(false);
    expect(opt.textContent).toContain('— in uso');

    select.value = 't1';
    aggiornaAvvisoSottoTendina(select, { id: 't1', stato: 'in_uso', nome: 'Trattore X' }, {
      utilizzo: { tipo: 'attivita', titolo: 'Erpicatura – Campo Nord', data: '2026-11-03', orario: '08:00' },
      tipoMezzo: 'trattore'
    });
    const avviso = document.getElementById('attivita-macchina-in-uso-avviso');
    expect(avviso).toBeTruthy();
    expect(avviso.style.display).toBe('block');
    expect(avviso.textContent).toContain('Erpicatura – Campo Nord');

    aggiornaAvvisoSottoTendina(select, { id: 't2', stato: 'disponibile' }, { silenzioso: false, tipoMezzo: 'trattore' });
    expect(avviso.style.display).toBe('none');
  });

  it('conferma salvataggio: OK salva, Annulla no; silenzioso se non in uso', () => {
    const ok = confermaSalvataggioMezzoInUso({ nome: 'X', stato: 'in_uso' }, { confirmFn: () => true });
    const no = confermaSalvataggioMezzoInUso({ nome: 'X', stato: 'in_uso' }, { confirmFn: () => false });
    const libero = confermaSalvataggioMezzoInUso({ nome: 'Y', stato: 'disponibile' }, { confirmFn: vi.fn() });
    expect(ok).toBe(true);
    expect(no).toBe(false);
    expect(libero).toBe(true);
    expect(messaggioConfermaMezzoInUso('X')).toContain('già in uso');
    expect(ensureAvvisoElement(document.createElement('select'))).toBeNull();
  });

  it('date Date/Timestamp/ISO diventano 26/12/2026 e i testi usano quel lavoro / quell\'attività', async () => {
    const { formatDateLikeToItalianShort } = await import('../core/js/date-format-it.js');
    expect(formatDateLikeToItalianShort('2026-12-26')).toBe('26/12/2026');
    expect(formatDateLikeToItalianShort(new Date('2026-12-26T12:00:00+01:00'))).toBe('26/12/2026');
    expect(formatDateLikeToItalianShort({ seconds: Date.parse('2026-12-26T11:00:00Z') / 1000 })).toBe('26/12/2026');
    expect(messaggioAvvisoMezzoInUso({
      tipo: 'lavoro',
      titolo: 'Potatura',
      data: '2026-12-26'
    })).toContain('quel lavoro');
    expect(messaggioAvvisoMezzoInUso({
      tipo: 'attivita',
      titolo: 'Erpicatura',
      data: new Date('2026-12-26T12:00:00+01:00')
    })).toContain("quell'attività");
    expect(messaggioAvvisoMezzoInUso({
      tipo: 'lavoro',
      titolo: 'Potatura',
      data: '2026-12-26'
    })).not.toMatch(/Sat |quell'lavoro/);
  });

  it('lavoro assegnato non mette il mezzo in uso; lo stesso lavoro non segnala sé stesso', () => {
    const lavori = [
      { id: 'l-ass', stato: 'assegnato', macchinaId: 't1', nome: 'Assegnato', dataInizio: '2026-12-26' },
      { id: 'l-self', stato: 'da_pianificare', macchinaId: 't1', nome: 'Questo', dataInizio: '2026-12-26' }
    ];
    expect(trovaUtilizzoMezzo('t1', { lavori })).toBeNull();
    expect(trovaLavoroPrevistoMezzo('t1', { lavori, escludiLavoroId: 'l-self', giorno: '2026-12-26' }).id).toBe('l-ass');
    expect(messaggioAvvisoMezzoPrevisto({ titolo: 'Assegnato', data: '2026-12-26' })).toContain('previsto per');
    expect(messaggioAvvisoMezzoPrevisto({ titolo: 'Assegnato', data: '2026-12-26' })).toContain('26/12/2026');
  });

  it('mezzo di un lavoro in corso resta in uso; guasto resta fuori da questa etichetta se non in corso', () => {
    expect(trovaUtilizzoMezzo('t1', {
      lavori: [{ id: 'l1', stato: 'in_corso', macchinaId: 't1', nome: 'In corso' }]
    }).tipo).toBe('lavoro');
    expect(isMezzoInUso({ id: 't1', stato: 'guasto' }, [])).toBe(false);
  });

  it('lavoro in corso con mezzo salvato disponibile: etichetta, avviso e conferma', () => {
    const lavori = [{ id: 'l1', stato: 'in_corso', macchinaId: 't1', attrezzoId: 'a1' }];
    expect(isMezzoInUso({ id: 't1', stato: 'disponibile' }, lavori)).toBe(true);
    expect(isMezzoInUso({ id: 'a1', stato: 'disponibile' }, lavori)).toBe(true);
    expect(etichettaOpzioneMezzo('T4', { id: 't1', stato: 'disponibile' }, lavori)).toBe('T4 — in uso');
    expect(isMezzoInUso({ id: 't1', stato: 'disponibile' }, [
      { id: 'l-ass', stato: 'assegnato', macchinaId: 't1' }
    ])).toBe(false);

    document.body.innerHTML = '<div class="form-group"><select id="lavoro-trattore"><option value="t1">T4</option></select></div>';
    const select = document.getElementById('lavoro-trattore');
    aggiornaAvvisoSottoTendina(select, { id: 't1', stato: 'disponibile', nome: 'T4' }, {
      utilizzo: { tipo: 'lavoro', titolo: 'Potatura', data: '2026-12-26' },
      tipoMezzo: 'trattore',
      lavoriInCorso: lavori
    });
    const avviso = document.getElementById('lavoro-trattore-in-uso-avviso');
    expect(avviso.style.display).toBe('block');
    expect(avviso.textContent).toContain('Potatura');

    const confirmFn = vi.fn(() => false);
    expect(confermaSalvataggioMezzoInUso({ id: 't1', nome: 'T4', stato: 'disponibile' }, {
      confirmFn,
      lavoriInCorso: lavori
    })).toBe(false);
    expect(confirmFn).toHaveBeenCalled();
  });
});
